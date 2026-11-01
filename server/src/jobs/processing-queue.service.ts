import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import type { Environment } from '../config/env';
import {
  CARD_GENERATION_JOB,
  DECK_INGEST_JOB,
  PROCESSING_QUEUE,
  type CardGenerationJobData,
  type DeckIngestJobData,
  type ProcessingJobData
} from './queue.constants';

@Injectable()
export class ProcessingQueueService implements OnModuleDestroy {
  private readonly queue: Queue<ProcessingJobData>;

  constructor(config: ConfigService<Environment, true>) {
    this.queue = new Queue(PROCESSING_QUEUE, {
      connection: { url: config.get('REDIS_URL', { infer: true }) },
      defaultJobOptions: {
        attempts: config.get('JOB_MAX_ATTEMPTS', { infer: true }),
        backoff: {
          type: 'exponential',
          delay: config.get('JOB_BACKOFF_MS', { infer: true })
        },
        removeOnComplete: 100,
        removeOnFail: 500
      }
    });
  }

  async enqueueDeckIngest(data: DeckIngestJobData): Promise<void> {
    await this.queue.add(DECK_INGEST_JOB, data, { jobId: data.processingJobId });
  }

  async enqueueCardGeneration(data: CardGenerationJobData): Promise<void> {
    await this.queue.add(CARD_GENERATION_JOB, data, { jobId: data.processingJobId });
  }

  async ping(): Promise<void> {
    // A cheap public-API round-trip to Redis; BullMQ v6 hides the raw client.
    await this.queue.getJobCounts('waiting');
  }

  async stats(): Promise<Record<'waiting' | 'active' | 'delayed' | 'failed' | 'completed', number>> {
    const counts = await this.queue.getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed');
    return {
      waiting: counts.waiting ?? 0,
      active: counts.active ?? 0,
      delayed: counts.delayed ?? 0,
      failed: counts.failed ?? 0,
      completed: counts.completed ?? 0
    };
  }

  async remove(jobId: string): Promise<boolean> {
    const job = await this.queue.getJob(jobId);
    if (!job) return false;
    try {
      await job.remove();
      return true;
    } catch (error) {
      if (error instanceof Error && /locked/i.test(error.message)) return false;
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }
}
