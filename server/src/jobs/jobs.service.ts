import { HttpStatus, Injectable } from '@nestjs/common';
import { DomainException } from '../common/domain.exception';
import { PrismaService } from '../prisma/prisma.service';
import { ProcessingQueueService } from './processing-queue.service';

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: ProcessingQueueService
  ) {}

  async get(ownerId: string, jobId: string) {
    const job = await this.prisma.processingJob.findFirst({
      where: { id: jobId, ownerId },
      // idempotencyKey is an internal queue key, not part of the API contract.
      omit: { idempotencyKey: true }
    });
    if (!job) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'JOB_NOT_FOUND', 'Không tìm thấy tác vụ xử lý.');
    }
    return job;
  }

  async cancel(ownerId: string, jobId: string) {
    const job = await this.prisma.processingJob.findFirst({ where: { id: jobId, ownerId } });
    if (!job) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'JOB_NOT_FOUND', 'Không tìm thấy tác vụ xử lý.');
    }
    if (job.status !== 'QUEUED') {
      throw new DomainException(
        HttpStatus.CONFLICT,
        'JOB_NOT_CANCELLABLE',
        'Chỉ có thể huỷ tác vụ đang chờ.'
      );
    }
    const removed = await this.queue.remove(jobId);
    if (!removed) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        'JOB_NOT_CANCELLABLE',
        'Tác vụ đã bắt đầu hoặc không còn trong hàng đợi.'
      );
    }
    await this.prisma.processingJob.update({
      where: { id: jobId },
      data: { status: 'CANCELLED', finishedAt: new Date() }
    });
    return { cancelled: true as const };
  }
}
