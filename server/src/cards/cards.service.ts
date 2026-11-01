import { HttpStatus, Injectable } from '@nestjs/common';
import type { Card, ProcessingJob } from '@prisma/client';
import { DomainException } from '../common/domain.exception';
import { PrismaService } from '../prisma/prisma.service';
import { CardGenerationService } from './card-generation.service';
import type { ListCardsQueryDto, UpdateCardDto } from './cards.dto';

const DAY_MS = 86_400_000;
const GENERATION_WINDOW_MS = 7 * DAY_MS;

const weekInclude = {
  week: { select: { id: true, index: true, title: true, course: { select: { id: true, title: true, code: true } } } }
} as const;

type WeekSummary = { id: string; index: number; title: string; course: { id: string; title: string; code: string | null } };
type CardWithWeek = Card & { week: WeekSummary };
type GenerationCapture = { id: string; weekId: string; takenAt: Date; week: WeekSummary };

@Injectable()
export class CardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly generation: CardGenerationService
  ) {}

  async list(ownerId: string, query: ListCardsQueryDto) {
    const cards = await this.prisma.card.findMany({
      where: {
        ownerId,
        ...(query.state ? { state: query.state } : {}),
        ...(query.weekId ? { weekId: query.weekId } : {}),
        week: { course: { archivedAt: null } }
      },
      include: weekInclude,
      orderBy: { createdAt: 'desc' },
      take: 500
    });
    return cards.map((card) => this.toResponse(card));
  }

  async due(ownerId: string, limit = 10, now = new Date()) {
    const cards = await this.prisma.card.findMany({
      where: { ownerId, state: 'ACCEPTED', nextReviewAt: { lte: now }, week: { course: { archivedAt: null } } },
      include: weekInclude,
      orderBy: [{ nextReviewAt: 'asc' }, { id: 'asc' }],
      take: limit
    });
    return cards.map((card) => this.toResponse(card));
  }

  /** Latest generation per capture that is still pending or failed (succeeded ones are not news). */
  async generations(ownerId: string) {
    const jobs = await this.prisma.processingJob.findMany({
      where: { ownerId, kind: 'CARD_GENERATION', createdAt: { gte: new Date(Date.now() - GENERATION_WINDOW_MS) } },
      orderBy: { createdAt: 'desc' },
      take: 200
    });
    const latest = new Map<string, ProcessingJob>();
    for (const job of jobs) if (!latest.has(job.refId)) latest.set(job.refId, job);
    const open = [...latest.values()].filter((job) => ['QUEUED', 'RUNNING', 'FAILED'].includes(job.status));
    if (open.length === 0) return [];
    const captures = await this.prisma.capture.findMany({
      where: { id: { in: open.map((job) => job.refId) }, ownerId, week: { course: { archivedAt: null } } },
      select: { id: true, weekId: true, takenAt: true, ...weekInclude }
    });
    const byId = new Map(captures.map((capture) => [capture.id, capture]));
    return open.flatMap((job) => {
      const capture = byId.get(job.refId);
      return capture ? [this.toGeneration(job, capture)] : [];
    });
  }

  async update(ownerId: string, cardId: string, input: UpdateCardDto) {
    const card = await this.findOwned(ownerId, cardId);
    if (input.action === 'REJECT') {
      if (card.state === 'REJECTED') return this.toResponse(card);
      if (card.state !== 'DRAFT') this.conflict('Thẻ đã duyệt không thể bị từ chối.');
      const updated = await this.prisma.card.update({ where: { id: card.id }, data: { state: 'REJECTED' }, include: weekInclude });
      return this.toResponse(updated);
    }

    if (card.state === 'REJECTED') this.conflict('Thẻ đã bị từ chối.');
    const edits = {
      ...(input.front !== undefined ? { front: input.front.trim() } : {}),
      ...(input.back !== undefined ? { back: input.back.trim() } : {})
    };
    if (edits.front === '' || edits.back === '') {
      throw new DomainException(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Nội dung thẻ không được để trống.');
    }
    if (card.state === 'ACCEPTED' && Object.keys(edits).length === 0) return this.toResponse(card);
    const updated = await this.prisma.card.update({
      where: { id: card.id },
      data: {
        ...edits,
        ...(card.state === 'DRAFT'
          ? { state: 'ACCEPTED' as const, reviewStep: 0, nextReviewAt: new Date(Date.now() + DAY_MS) }
          : {})
      },
      include: weekInclude
    });
    return this.toResponse(updated);
  }

  async generate(ownerId: string, captureId: string) {
    const capture = await this.prisma.capture.findFirst({
      where: { id: captureId, ownerId, week: { course: { archivedAt: null } } },
      include: weekInclude
    });
    if (!capture) throw new DomainException(HttpStatus.NOT_FOUND, 'CAPTURE_NOT_FOUND', 'Không tìm thấy ảnh chụp.');
    if (capture.matchStatus !== 'CONFIRMED' && capture.matchStatus !== 'NONE') {
      throw new DomainException(HttpStatus.CONFLICT, 'CAPTURE_NOT_CONFIRMED', 'Hãy xác nhận slide trước khi tạo thẻ.');
    }
    if (await this.generation.activeJob(capture.id)) {
      throw new DomainException(HttpStatus.CONFLICT, 'CARD_GENERATION_IN_PROGRESS', 'Đang tạo thẻ cho ảnh chụp này.');
    }
    if (!(await this.generation.hasSource(capture))) {
      throw new DomainException(HttpStatus.UNPROCESSABLE_ENTITY, 'CARD_SOURCE_EMPTY', 'Ảnh chụp không có nội dung để tạo thẻ.');
    }
    const job = await this.generation.regenerate(capture);
    return this.toGeneration(job!, capture);
  }

  private toGeneration(
    job: Pick<ProcessingJob, 'id' | 'status' | 'attempts' | 'errorCode' | 'errorMessage' | 'createdAt'>,
    capture: GenerationCapture
  ) {
    return {
      jobId: job.id,
      captureId: capture.id,
      weekId: capture.weekId,
      takenAt: capture.takenAt,
      status: job.status,
      attempts: job.attempts,
      errorCode: job.errorCode,
      errorMessage: job.errorMessage,
      createdAt: job.createdAt,
      week: this.toWeek(capture.week)
    };
  }

  private toWeek(week: WeekSummary) {
    return { id: week.id, index: week.index, title: week.title, course: week.course };
  }

  private async findOwned(ownerId: string, cardId: string): Promise<CardWithWeek> {
    const card = await this.prisma.card.findFirst({
      where: { id: cardId, ownerId, week: { course: { archivedAt: null } } },
      include: weekInclude
    });
    if (!card) throw new DomainException(HttpStatus.NOT_FOUND, 'CARD_NOT_FOUND', 'Không tìm thấy thẻ.');
    return card;
  }

  private conflict(message: string): never {
    throw new DomainException(HttpStatus.CONFLICT, 'CARD_INVALID_TRANSITION', message);
  }

  private toResponse(card: CardWithWeek) {
    return {
      id: card.id,
      weekId: card.weekId,
      captureId: card.captureId,
      slideId: card.slideId,
      front: card.front,
      back: card.back,
      sourceQuote: card.sourceQuote,
      state: card.state,
      flag: card.flag,
      promptVersion: card.promptVersion,
      generator: card.generator,
      reviewStep: card.reviewStep,
      nextReviewAt: card.nextReviewAt,
      createdAt: card.createdAt,
      updatedAt: card.updatedAt,
      week: this.toWeek(card.week)
    };
  }
}
