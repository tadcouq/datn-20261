import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Worker } from 'bullmq';
import type { Environment } from './config/env';
import { DeckIngestProcessor } from './jobs/deck-ingest.processor';
import {
  DECK_INGEST_JOB,
  PROCESSING_QUEUE,
  type DeckIngestJobData
} from './jobs/queue.constants';
import { WorkerModule } from './worker.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  const config = app.get(ConfigService<Environment, true>);
  const processor = app.get(DeckIngestProcessor);
  const worker = new Worker<DeckIngestJobData>(
    PROCESSING_QUEUE,
    async (job) => {
      if (job.name !== DECK_INGEST_JOB) throw new Error(`Unsupported job: ${job.name}`);
      await processor.process(job.data);
    },
    {
      connection: { url: config.get('REDIS_URL', { infer: true }) },
      concurrency: config.get('DECK_WORKER_CONCURRENCY', { infer: true })
    }
  );

  const shutdown = async () => {
    await worker.close();
    await app.close();
  };
  process.once('SIGTERM', () => void shutdown());
  process.once('SIGINT', () => void shutdown());
}

void bootstrap();
