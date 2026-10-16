import { HttpStatus, Injectable } from '@nestjs/common';
import { DomainException } from '../common/domain.exception';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService, private readonly storage: StorageService) {}

  async listReports() {
    const reports = await this.prisma.report.findMany({
      where: { status: 'OPEN', share: { deletedAt: null, status: 'READY' } },
      include: {
        reporter: { select: { id: true, email: true, displayName: true } },
        share: { include: { group: { select: { id: true, name: true } }, owner: { select: { id: true, email: true, displayName: true } } } }
      },
      orderBy: { createdAt: 'asc' },
      take: 100
    });
    return Promise.all(reports.map(async (report) => ({
      id: report.id,
      reason: report.reason,
      status: report.status,
      createdAt: report.createdAt,
      reporter: report.reporter,
      share: {
        id: report.share.id,
        group: report.share.group,
        owner: report.share.owner,
        thumbnailUrl: report.share.thumbnailKey ? await this.storage.signedGetUrl(report.share.thumbnailKey) : null
      }
    })));
  }

  async mediaUrl(adminId: string, reportId: string) {
    const report = await this.prisma.report.findFirst({
      where: { id: reportId, status: 'OPEN', share: { deletedAt: null, status: 'READY' } },
      include: { share: true }
    });
    if (!report?.share.objectKey) throw new DomainException(HttpStatus.NOT_FOUND, 'REPORT_NOT_FOUND', 'Không tìm thấy báo cáo đang mở.');
    await this.prisma.auditLog.create({
      data: { actorId: adminId, action: 'ADMIN_MEDIA_ACCESSED', resourceType: 'Report', resourceId: reportId }
    });
    return { url: await this.storage.signedGetUrl(report.share.objectKey) };
  }

  async resolve(adminId: string, reportId: string, action: 'REMOVE' | 'DISMISS') {
    const report = await this.prisma.report.findUnique({ where: { id: reportId }, include: { share: true } });
    if (!report || report.status !== 'OPEN') throw new DomainException(HttpStatus.NOT_FOUND, 'REPORT_NOT_FOUND', 'Không tìm thấy báo cáo đang mở.');
    const now = new Date();
    await this.prisma.$transaction(async (database) => {
      if (action === 'REMOVE') {
        await database.share.update({ where: { id: report.shareId }, data: { status: 'DELETED', deletedAt: now } });
        await database.report.updateMany({ where: { shareId: report.shareId, status: 'OPEN' }, data: { status: 'RESOLVED', resolvedAt: now } });
      } else {
        await database.report.update({ where: { id: reportId }, data: { status: 'DISMISSED', resolvedAt: now } });
      }
      await database.auditLog.create({
        data: { actorId: adminId, action: `REPORT_${action}`, resourceType: 'Report', resourceId: reportId, metadata: { shareId: report.shareId } }
      });
    });
    if (action === 'REMOVE') {
      const keys = [report.share.objectKey, report.share.thumbnailKey].filter((key): key is string => Boolean(key));
      await Promise.allSettled(keys.map((key) => this.storage.delete(key)));
    }
    return { resolved: true, action };
  }
}
