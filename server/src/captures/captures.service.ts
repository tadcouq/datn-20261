import { createHash } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Prisma, type Capture } from '@prisma/client';
import { isUUID } from 'class-validator';
import { CardGenerationService } from '../cards/card-generation.service';
import { DomainException } from '../common/domain.exception';
import { assertCourseMode } from '../courses/course-mode';
import { CoursesService } from '../courses/courses.service';
import { PrismaService } from '../prisma/prisma.service';
import { SlidesService } from '../slides/slides.service';
import type { ConfirmCaptureDto, CreateCaptureDto } from './captures.dto';

const IDEMPOTENCY_TTL_MS = 86_400_000;

@Injectable()
export class CapturesService {
  private readonly logger = new Logger(CapturesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly courses: CoursesService,
    private readonly slides: SlidesService,
    private readonly cardGeneration: CardGenerationService
  ) {}

  async create(ownerId: string, weekId: string, idempotencyKey: string, input: CreateCaptureDto) {
    const week = await this.courses.assertWeekOwner(ownerId, weekId);
    assertCourseMode(week.course.mode, ['FULL', 'PHOTO_NOTES'], 'Môn học loại Gia sư tự do không lưu ảnh chụp.');
    // PHOTO_NOTES has no slides: the capture is final as soon as it exists.
    const notesOnly = week.course.mode === 'PHOTO_NOTES';
    if (!isUUID(idempotencyKey)) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'VALIDATION_FAILED',
        'Idempotency-Key phải là UUID hợp lệ.',
        [{ field: 'Idempotency-Key', reason: 'isUuid' }]
      );
    }
    const fingerprint = this.fingerprint(ownerId, weekId, input);
    const replay = await this.replay(ownerId, idempotencyKey, fingerprint);
    if (replay) return replay;

    const ocrText = input.ocrSource === 'NONE' ? '' : input.ocrText.trim();
    const match = notesOnly
      ? { confidence: 'LOW' as const, bestScore: null, candidates: [] }
      : await this.slides.matchInWeek(weekId, ocrText);
    try {
      const capture = await this.prisma.$transaction(async (database) => {
        await database.idempotencyRecord.deleteMany({
          where: { key: idempotencyKey, expiresAt: { lte: new Date() } }
        });
        const created = await database.capture.create({
          data: {
            ownerId,
            weekId,
            takenAt: new Date(input.takenAt),
            ocrText,
            ocrSource: input.ocrSource,
            // The server only suggests; a slide is attached solely by confirm().
            matchStatus: notesOnly ? 'NONE' : match.candidates.length > 0 ? 'SUGGESTED' : 'PENDING',
            matchScore: match.bestScore,
            note: input.note?.trim() || null
          }
        });
        await database.idempotencyRecord.create({
          data: {
            key: idempotencyKey,
            userId: ownerId,
            fingerprint,
            statusCode: HttpStatus.CREATED,
            response: { kind: 'CAPTURE_CREATE', captureId: created.id },
            expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS)
          }
        });
        return created;
      });
      if (notesOnly) {
        // Same as confirm(); without OCR text no job is queued. The capture is already stored, so a
        // failure here must not fail the request (its replay would never retry); cards can be generated later.
        await this.cardGeneration.regenerate(capture).catch((error: unknown) => {
          this.logger.warn(`Card generation for capture ${capture.id} not started: ${error instanceof Error ? error.message : String(error)}`);
        });
      }
      return { ...this.toResponse(capture), match: { confidence: match.confidence, candidates: match.candidates } };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const concurrent = await this.replay(ownerId, idempotencyKey, fingerprint);
        if (concurrent) return concurrent;
      }
      throw error;
    }
  }

  async list(ownerId: string, weekId: string) {
    await this.courses.assertWeekOwner(ownerId, weekId);
    const captures = await this.prisma.capture.findMany({
      where: { ownerId, weekId },
      orderBy: { takenAt: 'desc' }
    });
    return captures.map((capture) => this.toResponse(capture));
  }

  async get(ownerId: string, captureId: string) {
    return this.detail(await this.findOwned(ownerId, captureId));
  }

  async confirm(ownerId: string, captureId: string, input: ConfirmCaptureDto) {
    const capture = await this.findOwned(ownerId, captureId);
    const slideId = input.slideId;
    const unchanged = slideId === null
      ? capture.matchStatus === 'NONE'
      : capture.matchStatus === 'CONFIRMED' && capture.slideId === slideId;
    if (unchanged) return this.toResponse(capture);

    if (slideId !== null) {
      const slide = await this.prisma.slide.findFirst({
        // Any week/chapter of the capture's own course; the capture itself stays in its week.
        where: { id: slideId, deck: { status: 'READY', week: { course: { ownerId, weeks: { some: { id: capture.weekId } } } } } },
        select: { id: true }
      });
      if (!slide) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          'CAPTURE_SLIDE_NOT_IN_WEEK',
          'Slide không thuộc môn học của ảnh chụp.',
          [{ field: 'slideId', reason: 'notInWeek' }]
        );
      }
    }
    const acceptedCards = await this.prisma.card.count({ where: { captureId, state: 'ACCEPTED' } });
    if (acceptedCards > 0) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        'CAPTURE_HAS_ACCEPTED_CARDS',
        'Ảnh chụp đã có thẻ được duyệt nên không đổi slide được.'
      );
    }
    const updated = await this.prisma.capture.update({
      where: { id: capture.id },
      data: { slideId, matchStatus: slideId === null ? 'NONE' : 'CONFIRMED' }
    });
    // Drafts belong to the previous slide choice; generate again from the new source.
    await this.cardGeneration.regenerate(updated);
    return this.toResponse(updated);
  }

  private async detail(capture: Capture) {
    const { confidence, candidates } = await this.slides.matchInWeek(capture.weekId, capture.ocrText);
    return { ...this.toResponse(capture), match: { confidence, candidates } };
  }

  private async findOwned(ownerId: string, captureId: string): Promise<Capture> {
    const capture = await this.prisma.capture.findFirst({
      where: { id: captureId, ownerId, week: { course: { archivedAt: null } } }
    });
    if (!capture) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'CAPTURE_NOT_FOUND', 'Không tìm thấy ảnh chụp.');
    }
    return capture;
  }

  private async replay(ownerId: string, key: string, fingerprint: string) {
    const record = await this.prisma.idempotencyRecord.findUnique({ where: { key } });
    if (!record || record.expiresAt <= new Date()) return null;
    const response = record.response as { kind?: string; captureId?: string };
    if (record.userId !== ownerId || record.fingerprint !== fingerprint ||
        response.kind !== 'CAPTURE_CREATE' || !response.captureId) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        'IDEMPOTENCY_KEY_REUSED',
        'Idempotency key đã được dùng với payload khác.'
      );
    }
    const capture = await this.prisma.capture.findFirst({ where: { id: response.captureId, ownerId } });
    if (!capture) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        'IDEMPOTENCY_RESOURCE_MISSING',
        'Tài nguyên của yêu cầu idempotent không còn tồn tại.'
      );
    }
    return this.detail(capture);
  }

  private fingerprint(ownerId: string, weekId: string, input: CreateCaptureDto): string {
    return createHash('sha256')
      .update(JSON.stringify(['CAPTURE_CREATE', ownerId, weekId, input.takenAt, input.ocrSource, input.ocrText, input.note ?? null]))
      .digest('hex');
  }

  private toResponse(capture: Capture) {
    return {
      id: capture.id,
      weekId: capture.weekId,
      slideId: capture.slideId,
      takenAt: capture.takenAt,
      ocrText: capture.ocrText,
      ocrSource: capture.ocrSource,
      matchScore: capture.matchScore,
      matchStatus: capture.matchStatus,
      note: capture.note,
      createdAt: capture.createdAt,
      updatedAt: capture.updatedAt
    };
  }
}
