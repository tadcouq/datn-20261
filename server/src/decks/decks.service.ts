import { createHash, randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { isUUID } from 'class-validator';
import { DomainException } from '../common/domain.exception';
import type { Environment } from '../config/env';
import { assertCourseMode } from '../courses/course-mode';
import { CoursesService } from '../courses/courses.service';
import { ProcessingQueueService } from '../jobs/processing-queue.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { deckFileName, detectDeckFile } from './deck-file';
import type { DeckKindValue } from './decks.dto';

@Injectable()
export class DecksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly courses: CoursesService,
    private readonly storage: StorageService,
    private readonly queue: ProcessingQueueService,
    private readonly config: ConfigService<Environment, true>
  ) {}

  async create(input: {
    ownerId: string;
    weekId: string;
    idempotencyKey: string;
    file?: Express.Multer.File;
    kind?: DeckKindValue;
  }) {
    const week = await this.courses.assertWeekOwner(input.ownerId, input.weekId);
    assertCourseMode(week.course.mode, ['FULL'], 'Chỉ môn học loại Đầy đủ mới có tài liệu slide.');
    if (!isUUID(input.idempotencyKey)) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'VALIDATION_FAILED',
        'Idempotency-Key phải là UUID hợp lệ.',
        [{ field: 'Idempotency-Key', reason: 'isUuid' }]
      );
    }
    if (!input.file) {
      throw new DomainException(HttpStatus.BAD_REQUEST, 'DECK_FILE_REQUIRED', 'Thiếu file PDF hoặc PPTX.');
    }
    if (input.file.size > this.config.get('MAX_DECK_UPLOAD_BYTES', { infer: true })) {
      throw new DomainException(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'DECK_TOO_LARGE',
        'Tài liệu vượt giới hạn dung lượng.'
      );
    }

    const detected = detectDeckFile(input.file.buffer);
    if (!detected) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        'DECK_UNSUPPORTED_FILE',
        'Chỉ hỗ trợ file PDF hoặc PPTX hợp lệ.'
      );
    }

    const fileHash = createHash('sha256').update(input.file.buffer).digest('hex');
    const fingerprint = this.fingerprint(input.ownerId, input.weekId, fileHash);
    const reservation = await this.prisma.idempotencyRecord.findUnique({
      where: { key: input.idempotencyKey }
    });
    const expiredAt = reservation && reservation.expiresAt <= new Date()
      ? reservation.expiresAt
      : null;
    const existingResponse = await this.replayIdempotentRequest(
      input.ownerId,
      input.weekId,
      input.idempotencyKey,
      fileHash,
      fingerprint
    );
    if (existingResponse) return existingResponse;

    const existingDeck = await this.prisma.deck.findUnique({
      where: { weekId_fileHash: { weekId: input.weekId, fileHash } }
    });
    if (existingDeck) {
      return this.bindExistingDeck(
        input.ownerId,
        input.weekId,
        input.idempotencyKey,
        fileHash,
        fingerprint,
        existingDeck,
        expiredAt
      );
    }

    const deckId = randomUUID();
    const sourceKey = `users/${input.ownerId}/weeks/${input.weekId}/decks/${deckId}/source.${detected.extension}`;
    try {
      await this.storage.put(sourceKey, input.file.buffer, detected.mimeType);
    } catch {
      throw new DomainException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'DECK_STORAGE_UNAVAILABLE',
        'Kho tài liệu tạm thời không khả dụng.'
      );
    }

    try {
      const result = await this.prisma.$transaction(async (database) => {
        if (expiredAt) {
          const removed = await database.idempotencyRecord.deleteMany({
            where: { key: input.idempotencyKey, expiresAt: expiredAt }
          });
          if (removed.count !== 1) this.idempotencyConflict();
        }
        const deck = await database.deck.create({
          data: {
            id: deckId,
            weekId: input.weekId,
            fileName: deckFileName(input.file!.originalname),
            fileHash,
            sourceKey,
            mimeType: detected.mimeType,
            byteSize: input.file!.size,
            kind: input.kind
          }
        });
        const job = await database.processingJob.create({
          data: {
            ownerId: input.ownerId,
            kind: 'DECK_INGEST',
            refId: deck.id,
            // IdempotencyRecord owns the client key and its expiry. Keep the
            // durable queue job on a separate UUID so an expired client key
            // can be reserved again without colliding with job history.
            idempotencyKey: randomUUID()
          }
        });
        await database.idempotencyRecord.create({
          data: {
            key: input.idempotencyKey,
            userId: input.ownerId,
            fingerprint,
            statusCode: HttpStatus.CREATED,
            response: { kind: 'DECK_UPLOAD', deckId: deck.id, jobId: job.id },
            expiresAt: new Date(Date.now() + 86_400_000)
          }
        });
        return { deck, job };
      });
      await this.enqueueOrFail(result.deck.id, result.job.id);
      return this.toResponse(result.deck, result.job.id);
    } catch (error) {
      const persisted = await this.prisma.deck.findUnique({ where: { id: deckId } }).catch(() => null);
      if (!persisted) await this.storage.delete(sourceKey).catch(() => undefined);
      if (this.isUniqueConstraint(error)) {
        const replay = await this.replayIdempotentRequest(
          input.ownerId,
          input.weekId,
          input.idempotencyKey,
          fileHash,
          fingerprint
        );
        if (replay) return replay;

        const concurrentDeck = await this.prisma.deck.findUnique({
          where: { weekId_fileHash: { weekId: input.weekId, fileHash } }
        });
        if (concurrentDeck) {
          return this.bindExistingDeck(
            input.ownerId,
            input.weekId,
            input.idempotencyKey,
            fileHash,
            fingerprint,
            concurrentDeck,
            expiredAt
          );
        }
      }

      throw error;
    }
  }

  async list(ownerId: string, weekId: string) {
    await this.courses.assertWeekOwner(ownerId, weekId);
    const decks = await this.prisma.deck.findMany({
      where: { weekId },
      include: {
        _count: { select: { slides: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    const jobs = decks.length === 0 ? [] : await this.prisma.processingJob.findMany({
      where: { kind: 'DECK_INGEST', refId: { in: decks.map((deck) => deck.id) } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, refId: true }
    });
    const latestJobByDeck = new Map<string, string>();
    for (const job of jobs) {
      if (!latestJobByDeck.has(job.refId)) latestJobByDeck.set(job.refId, job.id);
    }
    return decks.map((deck) => ({
      ...this.toResponse(deck, latestJobByDeck.get(deck.id) ?? null),
      slideCount: deck._count.slides
    }));
  }

  async get(ownerId: string, deckId: string) {
    const deck = await this.prisma.deck.findFirst({
      where: { id: deckId, week: { course: { ownerId, archivedAt: null } } },
      include: { _count: { select: { slides: true } } }
    });
    if (!deck) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'DECK_NOT_FOUND', 'Không tìm thấy tài liệu.');
    }
    const job = await this.prisma.processingJob.findFirst({
      where: { kind: 'DECK_INGEST', refId: deck.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true }
    });
    return { ...this.toResponse(deck, job?.id ?? null), slideCount: deck._count.slides };
  }

  /**
   * Deletes a READY or FAILED deck with its slides and files. Captures confirmed to one of its slides go back
   * to PENDING so the learner can pick again; cards keep their text (slide_id becomes null).
   */
  async remove(ownerId: string, deckId: string) {
    const deck = await this.prisma.deck.findFirst({
      where: { id: deckId, week: { course: { ownerId, archivedAt: null } } }
    });
    if (!deck) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'DECK_NOT_FOUND', 'Không tìm thấy tài liệu.');
    }
    if (deck.status === 'UPLOADED' || deck.status === 'PROCESSING') {
      throw new DomainException(HttpStatus.CONFLICT, 'DECK_PROCESSING', 'Tài liệu đang được xử lý, chờ xong rồi xoá.');
    }
    await this.prisma.$transaction(async (database) => {
      await database.capture.updateMany({
        where: { slide: { deckId: deck.id }, matchStatus: 'CONFIRMED' },
        data: { matchStatus: 'PENDING', matchScore: null }
      });
      await database.processingJob.deleteMany({ where: { kind: 'DECK_INGEST', refId: deck.id } });
      await database.deck.delete({ where: { id: deck.id } });
    });
    // Rows first: a file left behind is harmless, a row pointing at a missing file is not.
    await this.storage.deletePrefix(deck.sourceKey.slice(0, deck.sourceKey.lastIndexOf('/') + 1));
    return { deleted: true as const };
  }

  /** Lecture slides or an exercise sheet; only a label, matching treats both the same. */
  async updateKind(ownerId: string, deckId: string, kind: DeckKindValue) {
    const owned = await this.prisma.deck.findFirst({
      where: { id: deckId, week: { course: { ownerId, archivedAt: null } } },
      select: { id: true }
    });
    if (!owned) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'DECK_NOT_FOUND', 'Không tìm thấy tài liệu.');
    }
    const deck = await this.prisma.deck.update({
      where: { id: owned.id },
      data: { kind },
      include: { _count: { select: { slides: true } } }
    });
    const job = await this.prisma.processingJob.findFirst({
      where: { kind: 'DECK_INGEST', refId: deck.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true }
    });
    return { ...this.toResponse(deck, job?.id ?? null), slideCount: deck._count.slides };
  }

  /**
   * Re-runs ingest for a FAILED deck. The (weekId, fileHash) unique key means the
   * same file cannot be uploaded again, so this is the only way out of FAILED.
   * The source object is kept, and the processor replaces any partial slides.
   */
  async retry(ownerId: string, deckId: string) {
    const deck = await this.prisma.deck.findFirst({
      where: { id: deckId, week: { course: { ownerId, archivedAt: null } } }
    });
    if (!deck) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'DECK_NOT_FOUND', 'Không tìm thấy tài liệu.');
    }
    const notRetryable = () => new DomainException(
      HttpStatus.CONFLICT,
      'DECK_NOT_RETRYABLE',
      'Chỉ có thể xử lý lại tài liệu đang ở trạng thái lỗi.'
    );
    if (deck.status !== 'FAILED') throw notRetryable();

    const result = await this.prisma.$transaction(async (database) => {
      // Conditional update: two concurrent retries create only one job.
      const reset = await database.deck.updateMany({
        where: { id: deck.id, status: 'FAILED' },
        data: { status: 'UPLOADED', errorCode: null, errorMessage: null }
      });
      if (reset.count !== 1) throw notRetryable();
      const job = await database.processingJob.create({
        data: { ownerId, kind: 'DECK_INGEST', refId: deck.id, idempotencyKey: randomUUID() }
      });
      const updated = await database.deck.findUniqueOrThrow({
        where: { id: deck.id },
        include: { _count: { select: { slides: true } } }
      });
      return { deck: updated, job };
    });
    await this.enqueueOrFail(deck.id, result.job.id);
    return { ...this.toResponse(result.deck, result.job.id), slideCount: result.deck._count.slides };
  }

  private async enqueueOrFail(deckId: string, processingJobId: string): Promise<void> {
    try {
      await this.queue.enqueueDeckIngest({ processingJobId, deckId });
    } catch {
      await this.prisma.$transaction([
        this.prisma.deck.update({
          where: { id: deckId },
          data: {
            status: 'FAILED',
            errorCode: 'QUEUE_UNAVAILABLE',
            errorMessage: 'Không thể xếp tài liệu vào hàng đợi xử lý.'
          }
        }),
        this.prisma.processingJob.update({
          where: { id: processingJobId },
          data: {
            status: 'FAILED',
            errorCode: 'QUEUE_UNAVAILABLE',
            errorMessage: 'Không thể kết nối hàng đợi xử lý.',
            finishedAt: new Date()
          }
        })
      ]);
      throw new DomainException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'PROCESSING_QUEUE_UNAVAILABLE',
        'Hàng đợi xử lý tạm thời không khả dụng.'
      );
    }
  }

  private async replayIdempotentRequest(
    ownerId: string,
    weekId: string,
    idempotencyKey: string,
    fileHash: string,
    fingerprint = this.fingerprint(ownerId, weekId, fileHash)
  ) {
    const binding = await this.prisma.idempotencyRecord.findUnique({
      where: { key: idempotencyKey }
    });
    if (binding && binding.expiresAt > new Date()) {
      if (binding.userId !== ownerId || binding.fingerprint !== fingerprint) {
        this.idempotencyConflict();
      }
      const response = binding.response as { kind?: string; deckId?: string; jobId?: string };
      if (response.kind !== 'DECK_UPLOAD' || !response.deckId || !response.jobId) {
        this.idempotencyConflict();
      }
      const deck = await this.prisma.deck.findUnique({ where: { id: response.deckId } });
      if (deck?.weekId === weekId && deck.fileHash === fileHash) {
        return this.toResponse(deck, response.jobId);
      }
      throw new DomainException(
        HttpStatus.CONFLICT,
        'IDEMPOTENCY_RESOURCE_MISSING',
        'Tài nguyên của yêu cầu idempotent không còn tồn tại.'
      );
    }

    if (binding) return null;

    const existingJob = await this.prisma.processingJob.findUnique({
      where: { idempotencyKey }
    });
    if (!existingJob) return null;
    if (existingJob.ownerId !== ownerId || existingJob.kind !== 'DECK_INGEST') {
      this.idempotencyConflict();
    }
    const deck = await this.prisma.deck.findUnique({ where: { id: existingJob.refId } });
    if (deck?.weekId === weekId && deck.fileHash === fileHash) {
      return this.toResponse(deck, existingJob.id);
    }
    this.idempotencyConflict();
  }

  private async bindExistingDeck(
    ownerId: string,
    weekId: string,
    idempotencyKey: string,
    fileHash: string,
    fingerprint: string,
    deck: Parameters<DecksService['toResponse']>[0],
    expiredAt: Date | null = null
  ) {
    const canonicalJob = await this.prisma.processingJob.findFirst({
      where: { kind: 'DECK_INGEST', refId: deck.id },
      orderBy: { createdAt: 'asc' }
    });
    if (!canonicalJob) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        'DECK_JOB_NOT_FOUND',
        'Không tìm thấy tác vụ xử lý của tài liệu.'
      );
    }
    try {
      const bind = async (database: Pick<PrismaService, 'idempotencyRecord'>) => {
        if (expiredAt) {
          const removed = await database.idempotencyRecord.deleteMany({
            where: { key: idempotencyKey, expiresAt: expiredAt }
          });
          if (removed.count !== 1) this.idempotencyConflict();
        }
        await database.idempotencyRecord.create({
          data: {
            key: idempotencyKey,
            userId: ownerId,
            fingerprint,
            statusCode: HttpStatus.CREATED,
            response: { kind: 'DECK_UPLOAD', deckId: deck.id, jobId: canonicalJob.id },
            expiresAt: new Date(Date.now() + 86_400_000)
          }
        });
      };
      if (expiredAt) {
        await this.prisma.$transaction(bind);
      } else {
        await bind(this.prisma);
      }
      return this.toResponse(deck, canonicalJob.id);
    } catch (error) {
      if (this.isUniqueConstraint(error)) {
        const replay = await this.replayIdempotentRequest(
          ownerId,
          weekId,
          idempotencyKey,
          fileHash,
          fingerprint
        );
        if (replay) return replay;
      }
      throw error;
    }
  }

  private fingerprint(ownerId: string, weekId: string, fileHash: string): string {
    return createHash('sha256')
      .update('DECK_UPLOAD')
      .update(ownerId)
      .update(weekId)
      .update(fileHash)
      .digest('hex');
  }

  private idempotencyConflict(): never {
    throw new DomainException(
      HttpStatus.CONFLICT,
      'IDEMPOTENCY_KEY_REUSED',
      'Idempotency key đã được dùng với payload khác.'
    );
  }

  private isUniqueConstraint(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private toResponse(deck: {
    id: string;
    weekId: string;
    fileName: string;
    mimeType: string;
    byteSize: number;
    status: string;
    kind: string;
    pageCount: number | null;
    errorCode: string | null;
    errorMessage: string | null;
    createdAt: Date;
    updatedAt: Date;
  }, jobId: string | null) {
    return {
      id: deck.id,
      weekId: deck.weekId,
      fileName: deck.fileName,
      mimeType: deck.mimeType,
      byteSize: deck.byteSize,
      status: deck.status,
      kind: deck.kind,
      pageCount: deck.pageCount,
      error: deck.errorCode ? { code: deck.errorCode, message: deck.errorMessage } : null,
      jobId,
      createdAt: deck.createdAt,
      updatedAt: deck.updatedAt
    };
  }
}
