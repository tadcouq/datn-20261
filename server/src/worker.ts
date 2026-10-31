import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { hostname } from 'node:os';
import type { Environment } from './config/env';
import { DeckIngestProcessor } from './jobs/deck-ingest.processor';
import {
  DECK_INGEST_JOB,
  PROCESSING_QUEUE,
  type DeckIngestJobData
} from './jobs/queue.constants';
import { deckToolCommands, probeTools, startHeartbeat } from './status/worker-heartbeat';
import { WorkerModule } from './worker.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  const config = app.get(ConfigService<Environment, true>);
  const processor = app.get(DeckIngestProcessor);
  const connection = { url: config.get('REDIS_URL', { infer: true }) };

  const queue = new Queue<DeckIngestJobData>(PROCESSING_QUEUE, { connection });
  try {
    const lost = await processor.reconcileOrphans(async (id) => Boolean(await queue.getJob(id)));
    if (lost > 0) console.warn(`Marked ${lost} orphaned deck ingest job(s) as FAILED`);
  } catch (error) {
    console.error('Deck ingest orphan reconciliation failed', error);
  } finally {
    await queue.close();
  }

  const worker = new Worker<DeckIngestJobData>(
    PROCESSING_QUEUE,
    async (job) => {
      if (job.name !== DECK_INGEST_JOB) throw new Error(`Unsupported job: ${job.name}`);
      await processor.process(job.data, {
        attemptsMade: job.attemptsMade,
        maxAttempts: job.opts.attempts ?? 1
      });
    },
    {
      connection,
      concurrency: config.get('DECK_WORKER_CONCURRENCY', { infer: true })
    }
  );

  // A worker killed mid-job never reaches the processor's catch block. BullMQ
  // retries stalled jobs and finally fails them here, so mirror that in Postgres.
  worker.on('failed', (job, error) => {
    if (!job || job.name !== DECK_INGEST_JOB || !/stalled/i.test(error.message)) return;
    void processor
      .markFailed(
        job.data.processingJobId,
        job.data.deckId,
        'DECK_WORKER_STALLED',
        'Tiến trình xử lý tài liệu bị gián đoạn.'
      )
      .catch((markError: unknown) => console.error('Failed to record stalled deck job', markError));
  });

  // Advertise this worker and its deck tools so /status can show a missing
  // LibreOffice/Poppler install before the first upload fails.
  const tools = await probeTools(deckToolCommands({
    libreoffice: config.get('LIBREOFFICE_BIN', { infer: true }),
    pdfinfo: config.get('PDFINFO_BIN', { infer: true }),
    pdftoppm: config.get('PDFTOPPM_BIN', { infer: true }),
    pdftotext: config.get('PDFTOTEXT_BIN', { infer: true })
  }));
  for (const tool of tools) {
    if (tool.ok) console.log(`Deck tool ${tool.name}: ${tool.version ?? 'ok'}`);
    else console.error(`Deck tool ${tool.name} (${tool.bin}) unavailable: ${tool.error}. Run scripts/install-deck-tools.sh or use the Docker image.`);
  }
  const redis = new Redis(connection.url, { maxRetriesPerRequest: 1 });
  redis.on('error', () => undefined);
  const startedAt = new Date().toISOString();
  const stopHeartbeat = startHeartbeat(redis, () => ({
    id: `${hostname()}:${process.pid}`,
    hostname: hostname(),
    pid: process.pid,
    startedAt,
    updatedAt: new Date().toISOString(),
    concurrency: config.get('DECK_WORKER_CONCURRENCY', { infer: true }),
    tools
  }));

  const shutdown = async () => {
    await stopHeartbeat();
    redis.disconnect();
    await worker.close();
    await app.close();
  };
  process.once('SIGTERM', () => void shutdown());
  process.once('SIGINT', () => void shutdown());
}

void bootstrap();
