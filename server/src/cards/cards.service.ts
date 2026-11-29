import { HttpStatus, Injectable } from '@nestjs/common';
import type { Card, ProcessingJob } from '@prisma/client';
import { finalizeCards, MAX_CARDS } from '../ai/card-prompt';
import { CLIENT_RUN_PROVIDERS, clientRunProviderFor, isClientRunProvider, type ClientRunProvider } from '../ai/llm.types';
import { DomainException } from '../common/domain.exception';
import { PrismaService } from '../prisma/prisma.service';
import { CardGenerationService } from './card-generation.service';
import type { ListCardsQueryDto, SubmitDeviceDraftsDto, UpdateCardDto } from './cards.dto';
import { existingFronts, writeDrafts } from './draft-writer';

const DAY_MS = 86_400_000;
const GENERATION_WINDOW_MS = 7 * DAY_MS;
/** A full page means there may be more: the client asks again with the last id as cursor. */
const PAGE_SIZE = 500;

const OPEN_STATUSES = ['QUEUED', 'RUNNING'] as const;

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
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: PAGE_SIZE,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {})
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
      // Draft: not wanted. Accepted: dropped from the schedule; its reviews are kept.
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

  /** What the iPhone needs to run an Apple Intelligence generation for this capture, and where to run it. */
  async cardSource(ownerId: string, captureId: string) {
    const capture = await this.findCapture(ownerId, captureId);
    const runtime = CLIENT_RUN_PROVIDERS[(await this.storedClientProvider(ownerId)) ?? 'APPLE_ON_DEVICE'];
    const job = await this.prisma.processingJob.findFirst({
      where: { kind: 'CARD_GENERATION', refId: capture.id, runsOnDevice: true, status: { in: [...OPEN_STATUSES] } },
      orderBy: { createdAt: 'desc' },
      select: { id: true }
    });
    return {
      captureId: capture.id,
      jobId: job?.id ?? null,
      slideText: capture.slide?.text ?? '',
      ocrText: capture.ocrText,
      existingFronts: await existingFronts(this.prisma, capture),
      maxCards: MAX_CARDS,
      runtime: runtime.runtime,
      promptVersion: runtime.promptVersion
    };
  }

  /**
   * Stores the drafts an iPhone generated with Apple Intelligence. The same checks as the worker
   * apply (quote must be in the source, no repeated fronts); a stale job is refused.
   */
  async submitDeviceDrafts(ownerId: string, captureId: string, input: SubmitDeviceDraftsDto) {
    const capture = await this.findCapture(ownerId, captureId);
    const job = await this.prisma.processingJob.findFirst({
      where: { id: input.jobId, ownerId, kind: 'CARD_GENERATION', refId: capture.id, runsOnDevice: true }
    });
    if (!job || !(OPEN_STATUSES as readonly string[]).includes(job.status)) this.stale();
    // Drafts made by a runtime the user has since switched away from are not stored.
    const provider = clientRunProviderFor(input.runtime ?? 'ON_DEVICE');
    const stored = await this.storedClientProvider(ownerId);
    if (stored && stored !== provider) this.stale();
    const { model, promptVersion } = CLIENT_RUN_PROVIDERS[provider];
    const claim = { ownerId, status: { in: [...OPEN_STATUSES] } };

    if (input.errorCode) {
      const failed = await this.prisma.processingJob.updateMany({
        where: { ...claim, id: job.id },
        data: {
          status: 'FAILED',
          attempts: { increment: 1 },
          errorCode: input.errorCode,
          errorMessage: (input.message ?? 'Apple Intelligence không tạo được thẻ.').slice(0, 500),
          finishedAt: new Date()
        }
      });
      if (failed.count === 0) this.stale();
      return { status: 'FAILED' as const, cards: [] };
    }

    const source = { slideText: capture.slide?.text ?? '', ocrText: capture.ocrText };
    const parsed = (input.cards ?? [])
      .map((card) => ({ front: card.front.trim(), back: card.back.trim(), sourceQuote: card.sourceQuote.trim() }))
      .filter((card) => card.front && card.back)
      .slice(0, MAX_CARDS);
    const cards = finalizeCards(parsed, source, await existingFronts(this.prisma, capture));
    const written = await writeDrafts(this.prisma, {
      jobId: job.id,
      claim,
      capture,
      cards,
      promptVersion,
      generator: `${provider}:${model}`,
      usage: {
        source: 'DEVICE',
        provider,
        model,
        promptVersion,
        inputTokens: null,
        outputTokens: null,
        cards: cards.length
      }
    });
    if (!written) this.stale();
    const drafts = await this.prisma.card.findMany({
      where: { captureId: capture.id, state: 'DRAFT' },
      include: weekInclude,
      orderBy: { createdAt: 'asc' }
    });
    return { status: 'SUCCEEDED' as const, cards: drafts.map((card) => this.toResponse(card)) };
  }

  private async storedClientProvider(ownerId: string): Promise<ClientRunProvider | null> {
    const stored = await this.prisma.userAiProvider.findUnique({ where: { ownerId }, select: { provider: true } });
    return isClientRunProvider(stored?.provider) ? stored.provider : null;
  }

  private async findCapture(ownerId: string, captureId: string) {
    const capture = await this.prisma.capture.findFirst({
      where: { id: captureId, ownerId, week: { course: { archivedAt: null } } },
      include: { slide: { select: { text: true } } }
    });
    if (!capture) throw new DomainException(HttpStatus.NOT_FOUND, 'CAPTURE_NOT_FOUND', 'Không tìm thấy ảnh chụp.');
    return capture;
  }

  private stale(): never {
    throw new DomainException(
      HttpStatus.CONFLICT,
      'CARD_GENERATION_STALE',
      'Yêu cầu tạo thẻ này đã cũ hoặc đã xong; danh sách sẽ được làm mới.'
    );
  }

  private toGeneration(
    job: Pick<ProcessingJob, 'id' | 'status' | 'attempts' | 'errorCode' | 'errorMessage' | 'createdAt' | 'runsOnDevice'>,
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
      runsOnDevice: job.runsOnDevice,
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
