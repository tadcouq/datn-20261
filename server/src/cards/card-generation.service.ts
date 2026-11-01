import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { ProcessingJob } from '@prisma/client';
import { AiConfigService } from '../ai/ai-config.service';
import { hasSourceText } from '../ai/card-prompt';
import { ProcessingQueueService } from '../jobs/processing-queue.service';
import { PrismaService } from '../prisma/prisma.service';

export interface GenerationTarget {
  id: string;
  ownerId: string;
  slideId: string | null;
  ocrText: string;
}

/** Replaces a capture's draft cards with a fresh CARD_GENERATION job. */
@Injectable()
export class CardGenerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: ProcessingQueueService,
    private readonly ai: AiConfigService
  ) {}

  async hasSource(capture: GenerationTarget): Promise<boolean> {
    const slide = capture.slideId
      ? await this.prisma.slide.findUnique({ where: { id: capture.slideId }, select: { text: true } })
      : null;
    return hasSourceText({ slideText: slide?.text ?? '', ocrText: capture.ocrText });
  }

  async activeJob(captureId: string): Promise<ProcessingJob | null> {
    return this.prisma.processingJob.findFirst({
      where: { kind: 'CARD_GENERATION', refId: captureId, status: { in: ['QUEUED', 'RUNNING'] } },
      orderBy: { createdAt: 'desc' }
    });
  }

  /**
   * Cancels pending generations and drops drafts for the capture; when it has
   * source text, queues a new generation. Accepted/rejected cards are kept.
   * With Apple Intelligence the job is only recorded: the iPhone picks it up and posts the drafts.
   */
  async regenerate(capture: GenerationTarget): Promise<ProcessingJob | null> {
    const withSource = await this.hasSource(capture);
    const runsOnDevice = withSource && await this.ai.runsOnDevice(capture.ownerId);
    const { cancelled, job } = await this.prisma.$transaction(async (database) => {
      const stale = await database.processingJob.findMany({
        where: { kind: 'CARD_GENERATION', refId: capture.id, status: { in: ['QUEUED', 'RUNNING'] } },
        select: { id: true }
      });
      await database.processingJob.updateMany({
        where: { id: { in: stale.map(({ id }) => id) } },
        data: { status: 'CANCELLED', finishedAt: new Date() }
      });
      await database.card.deleteMany({ where: { captureId: capture.id, state: 'DRAFT' } });
      const created = withSource
        ? await database.processingJob.create({
            data: {
              ownerId: capture.ownerId,
              kind: 'CARD_GENERATION',
              refId: capture.id,
              idempotencyKey: randomUUID(),
              runsOnDevice
            }
          })
        : null;
      return { cancelled: stale.map(({ id }) => id), job: created };
    });

    await Promise.allSettled(cancelled.map((id) => this.queue.remove(id)));
    if (!job || job.runsOnDevice) return job;
    try {
      await this.queue.enqueueCardGeneration({ processingJobId: job.id, captureId: capture.id });
      return job;
    } catch {
      return this.prisma.processingJob.update({
        where: { id: job.id },
        data: {
          status: 'FAILED',
          errorCode: 'CARD_ENQUEUE_FAILED',
          errorMessage: 'Không đưa được tác vụ tạo thẻ vào hàng đợi.',
          finishedAt: new Date()
        }
      });
    }
  }
}
