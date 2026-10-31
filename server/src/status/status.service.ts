import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { withTimeout } from '../common/with-timeout';
import type { Environment } from '../config/env';
import { ProcessingQueueService } from '../jobs/processing-queue.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { evaluateOverall, type DependencyCheck, type StatusSnapshot } from './status-page';
import { readHeartbeats } from './worker-heartbeat';

const PROBE_TIMEOUT_MS = 2_000;

function readVersion(): string {
  try {
    return (JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { version?: string }).version ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

async function measure(name: string, probe: () => Promise<unknown>): Promise<DependencyCheck> {
  const started = performance.now();
  try {
    await withTimeout(probe(), PROBE_TIMEOUT_MS);
    return { name, ok: true, latencyMs: Math.round(performance.now() - started) };
  } catch (error) {
    return { name, ok: false, latencyMs: Math.round(performance.now() - started), error: error instanceof Error ? error.message.slice(0, 200) : 'failed' };
  }
}

const settle = <T>(promise: Promise<T>) => withTimeout(promise, PROBE_TIMEOUT_MS).catch(() => null);

@Injectable()
export class StatusService implements OnModuleDestroy {
  private readonly version = readVersion();
  private readonly redis: Redis;

  constructor(
    private readonly config: ConfigService<Environment, true>,
    private readonly prisma: PrismaService,
    private readonly queue: ProcessingQueueService,
    private readonly storage: StorageService
  ) {
    this.redis = new Redis(config.get('REDIS_URL', { infer: true }), { lazyConnect: true, maxRetriesPerRequest: 1 });
    this.redis.on('error', () => undefined);
  }

  async snapshot(): Promise<StatusSnapshot> {
    const [checks, migrations, queue, heartbeats, data] = await Promise.all([
      Promise.all([
        measure('database', () => this.prisma.$queryRaw`SELECT 1`),
        measure('redis', () => this.queue.ping()),
        measure('storage', () => this.storage.ping())
      ]),
      settle(this.migrations()),
      settle(this.queue.stats()),
      settle(readHeartbeats(this.redis)),
      settle(this.data())
    ]);
    const now = Date.now();
    const workers = (heartbeats ?? []).map((worker) => ({
      ...worker,
      ageSeconds: Math.max(0, Math.round((now - Date.parse(worker.updatedAt)) / 1000))
    }));
    const get = <K extends keyof Environment>(key: K) => this.config.get(key, { infer: true });
    return {
      generatedAt: new Date(now).toISOString(),
      overall: evaluateOverall(checks, workers),
      app: {
        version: this.version,
        nodeEnv: get('NODE_ENV'),
        uptimeSeconds: Math.round(process.uptime()),
        apiPrefix: get('API_PREFIX'),
        mediaEndpoint: get('S3_PUBLIC_ENDPOINT') ?? null,
        limits: {
          MAX_DECK_UPLOAD_BYTES: get('MAX_DECK_UPLOAD_BYTES'),
          MAX_DECK_PAGES: get('MAX_DECK_PAGES'),
          MAX_UPLOAD_BYTES: get('MAX_UPLOAD_BYTES'),
          JOB_MAX_ATTEMPTS: get('JOB_MAX_ATTEMPTS'),
          DECK_TOOL_TIMEOUT_MS: get('DECK_TOOL_TIMEOUT_MS')
        }
      },
      checks,
      migrations,
      queue,
      workers,
      data
    };
  }

  private async migrations(): Promise<StatusSnapshot['migrations']> {
    const rows = await this.prisma.$queryRaw<{ migration_name: string; finished_at: Date }[]>`
      SELECT migration_name, finished_at FROM _prisma_migrations
      WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
      ORDER BY finished_at DESC, migration_name DESC`;
    return {
      applied: rows.length,
      latest: rows[0]?.migration_name ?? null,
      latestAt: rows[0]?.finished_at?.toISOString() ?? null
    };
  }

  private async data(): Promise<StatusSnapshot['data']> {
    const [users, courses, captures, decks, jobs] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.course.count(),
      this.prisma.capture.count(),
      this.prisma.deck.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.processingJob.groupBy({ by: ['status'], _count: { _all: true } })
    ]);
    const byStatus = (rows: { status: string; _count: { _all: number } }[]) =>
      Object.fromEntries(rows.map((row) => [row.status, row._count._all]));
    return { users, courses, captures, decks: byStatus(decks), jobs: byStatus(jobs) };
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}
