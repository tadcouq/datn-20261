import { Injectable } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';
import { AiConfigService, type ResolvedLlm } from '../ai/ai-config.service';
import { buildCardRequest, finalizeCards, hasSourceText, parseCardReply, PROMPT_VERSION } from '../ai/card-prompt';
import { LlmError } from '../ai/llm.types';
import { UnsafeUrlError } from '../ai/url-guard';
import { PrismaService } from '../prisma/prisma.service';
import type { CardGenerationJobData } from './queue.constants';

const ORPHAN_GRACE_MS = 10 * 60 * 1000;

export interface CardGenerationAttempt {
  attemptsMade: number;
  maxAttempts: number;
}

class GenerationError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

@Injectable()
export class CardGenerationProcessor {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiConfigService
  ) {}

  async process(
    data: CardGenerationJobData,
    attempt: CardGenerationAttempt = { attemptsMade: 0, maxAttempts: 1 }
  ): Promise<void> {
    const processingJob = await this.prisma.processingJob.findUnique({ where: { id: data.processingJobId } });
    if (!processingJob || processingJob.status === 'CANCELLED' || processingJob.status === 'SUCCEEDED') return;

    await this.prisma.processingJob.update({
      where: { id: processingJob.id },
      data: { status: 'RUNNING', attempts: { increment: 1 }, startedAt: new Date() }
    });

    try {
      const capture = await this.prisma.capture.findUnique({
        where: { id: data.captureId },
        include: { slide: { select: { text: true } } }
      });
      if (!capture) throw new GenerationError('CAPTURE_NOT_FOUND', 'Không tìm thấy ảnh chụp.');
      if (capture.matchStatus !== 'CONFIRMED' && capture.matchStatus !== 'NONE') {
        throw new GenerationError('CARD_CAPTURE_NOT_CONFIRMED', 'Ảnh chụp chưa được xác nhận slide.');
      }
      const source = { slideText: capture.slide?.text ?? '', ocrText: capture.ocrText };
      if (!hasSourceText(source)) throw new GenerationError('CARD_SOURCE_EMPTY', 'Không có nội dung để tạo thẻ.');

      const resolved = await this.resolve(capture.ownerId);
      const result = await this.ai.create(resolved.config).complete(buildCardRequest(source));
      const parsed = parseCardReply(result.text);

      // Only cards from other captures (or already accepted ones) count as duplicates; this capture's drafts are replaced.
      const others = await this.prisma.card.findMany({
        where: { ownerId: capture.ownerId, weekId: capture.weekId, state: { in: ['DRAFT', 'ACCEPTED'] } },
        select: { front: true, captureId: true, state: true }
      });
      const existingFronts = others
        .filter((card) => card.captureId !== capture.id || card.state === 'ACCEPTED')
        .map((card) => card.front);
      const cards = finalizeCards(parsed, source, existingFronts);
      const generator = `${resolved.config.provider}:${resolved.config.model}`.slice(0, 140);

      await this.prisma.$transaction(async (database) => {
        const claimed = await database.processingJob.updateMany({
          where: { id: processingJob.id, status: 'RUNNING' },
          data: {
            status: 'SUCCEEDED',
            finishedAt: new Date(),
            errorCode: null,
            errorMessage: null,
            usage: {
              source: resolved.source,
              provider: resolved.config.provider,
              model: resolved.config.model,
              promptVersion: PROMPT_VERSION,
              inputTokens: result.usage.inputTokens,
              outputTokens: result.usage.outputTokens,
              cards: cards.length
            }
          }
        });
        // A newer confirm/regenerate cancelled this job meanwhile: its result is stale.
        if (claimed.count === 0) return;
        await database.card.deleteMany({ where: { captureId: capture.id, state: 'DRAFT' } });
        if (cards.length === 0) return;
        await database.card.createMany({
          data: cards.map((card) => ({
            ownerId: capture.ownerId,
            weekId: capture.weekId,
            captureId: capture.id,
            slideId: capture.slideId,
            front: card.front,
            back: card.back,
            sourceQuote: card.sourceQuote,
            flag: card.flag,
            state: 'DRAFT' as const,
            promptVersion: PROMPT_VERSION,
            generator
          }))
        });
      });
    } catch (error) {
      const { code, message, deterministic } = this.classify(error);
      const finalAttempt = attempt.attemptsMade + 1 >= attempt.maxAttempts;
      if (!deterministic && !finalAttempt) {
        await this.prisma.processingJob.updateMany({
          where: { id: processingJob.id, status: 'RUNNING' },
          data: { status: 'QUEUED', errorCode: code, errorMessage: message }
        });
        throw new Error(`${code}: ${message}`);
      }
      await this.markFailed(processingJob.id, code, message);
      throw deterministic ? new UnrecoverableError(`${code}: ${message}`) : new Error(`${code}: ${message}`);
    }
  }

  async markFailed(processingJobId: string, code: string, message: string): Promise<void> {
    await this.prisma.processingJob.updateMany({
      where: { id: processingJobId, status: { in: ['QUEUED', 'RUNNING'] } },
      data: { status: 'FAILED', errorCode: code, errorMessage: message.slice(0, 500), finishedAt: new Date() }
    });
  }

  async reconcileOrphans(existsInQueue: (processingJobId: string) => Promise<boolean>): Promise<number> {
    const candidates = await this.prisma.processingJob.findMany({
      where: {
        kind: 'CARD_GENERATION',
        status: { in: ['QUEUED', 'RUNNING'] },
        createdAt: { lt: new Date(Date.now() - ORPHAN_GRACE_MS) }
      },
      select: { id: true }
    });
    let failed = 0;
    for (const job of candidates) {
      if (await existsInQueue(job.id)) continue;
      await this.markFailed(job.id, 'CARD_JOB_LOST', 'Tác vụ tạo thẻ không còn trong hàng đợi.');
      failed += 1;
    }
    return failed;
  }

  private async resolve(ownerId: string): Promise<ResolvedLlm> {
    let resolved: ResolvedLlm | null;
    try {
      resolved = await this.ai.resolve(ownerId);
    } catch {
      // Wrong or rotated AI_KEY_ENCRYPTION_KEY: the stored key cannot be read back.
      throw new GenerationError('AI_KEY_UNREADABLE', 'Không đọc được API key đã lưu; hãy nhập lại key.');
    }
    if (!resolved) throw new GenerationError('AI_PROVIDER_NOT_CONFIGURED', 'Chưa cấu hình AI provider.');
    return resolved;
  }

  private classify(error: unknown): { code: string; message: string; deterministic: boolean } {
    if (error instanceof GenerationError) return { code: error.code, message: error.message, deterministic: true };
    if (error instanceof LlmError) return { code: error.code, message: error.message, deterministic: !error.retryable };
    if (error instanceof UnsafeUrlError) return { code: 'AI_BASE_URL_UNSAFE', message: error.message, deterministic: true };
    // Unknown errors may carry request details; never copy their message.
    return { code: 'CARD_GENERATION_FAILED', message: 'Tạo thẻ thất bại.', deterministic: false };
  }
}
