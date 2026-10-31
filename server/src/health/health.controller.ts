import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ProcessingQueueService } from '../jobs/processing-queue.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

type ReadyChecks = { database: 'up'; redis: 'up'; storage: 'up' };

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: ProcessingQueueService,
    private readonly storage: StorageService
  ) {}

  @Get('live')
  live(): { status: 'ok'; timestamp: string } {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('ready')
  async ready(): Promise<{ status: 'ready'; checks: ReadyChecks }> {
    const probes = {
      database: () => this.prisma.$queryRaw`SELECT 1`,
      redis: () => this.queue.ping(),
      storage: () => this.storage.ping()
    };
    const results = await Promise.allSettled(
      Object.values(probes).map((probe) => withTimeout(probe(), 2_000))
    );
    const failed = Object.keys(probes).filter((_, index) => results[index]!.status === 'rejected');
    if (failed.length > 0) {
      throw new ServiceUnavailableException({
        code: 'DEPENDENCY_UNAVAILABLE',
        message: `Dependencies not ready: ${failed.join(', ')}`,
        details: failed.map((name) => ({ field: name, reason: 'down' }))
      });
    }
    return { status: 'ready', checks: { database: 'up', redis: 'up', storage: 'up' } };
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
