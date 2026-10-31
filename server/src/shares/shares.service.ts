import { createHash, randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, type Share } from '@prisma/client';
import sharp, { type OutputInfo } from 'sharp';
import { isUUID } from 'class-validator';
import { DomainException } from '../common/domain.exception';
import type { Environment } from '../config/env';
import { GroupsService } from '../groups/groups.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import type { CreateShareDto } from './shares.dto';

export interface ShareResponse {
  id: string;
  groupId: string;
  ownerId: string;
  clientMediaId: string;
  status: 'ready';
  width: number;
  height: number;
  thumbnailUrl: string;
  createdAt: Date;
}

@Injectable()
export class SharesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly groups: GroupsService,
    private readonly storage: StorageService,
    private readonly config: ConfigService<Environment, true>
  ) {}

  async create(input: {
    userId: string;
    groupId: string;
    idempotencyKey: string;
    dto: CreateShareDto;
    file?: Express.Multer.File;
  }): Promise<ShareResponse> {
    await this.groups.assertMember(input.userId, input.groupId);
    if (!isUUID(input.idempotencyKey)) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'VALIDATION_FAILED',
        'Idempotency-Key phải là UUID hợp lệ.',
        [{ field: 'Idempotency-Key', reason: 'isUuid' }]
      );
    }
    if (!input.file) {
      throw new DomainException(HttpStatus.BAD_REQUEST, 'MEDIA_FILE_REQUIRED', 'Thiếu file ảnh.');
    }
    if (input.file.size > this.config.get('MAX_UPLOAD_BYTES', { infer: true })) {
      throw new DomainException(HttpStatus.PAYLOAD_TOO_LARGE, 'MEDIA_TOO_LARGE', 'Ảnh vượt giới hạn dung lượng.');
    }

    const legacyFingerprint = createHash('sha256')
      .update(input.userId)
      .update(input.groupId)
      .update(input.dto.clientMediaId)
      .update(input.dto.capturedAt)
      .update(String(input.dto.width))
      .update(String(input.dto.height))
      .update(input.file.buffer)
      .digest('hex');
    const fingerprint = createHash('sha256')
      .update('SHARE_CREATE')
      .update(input.userId)
      .update(input.groupId)
      .update(input.dto.clientMediaId)
      .update(input.dto.capturedAt)
      .update(String(input.dto.width))
      .update(String(input.dto.height))
      .update(input.file.buffer)
      .digest('hex');
    const replay = await this.prisma.idempotencyRecord.findUnique({ where: { key: input.idempotencyKey } });
    if (replay && replay.expiresAt > new Date()) {
      const stable = replay.response as { kind?: string; shareId?: string };
      const legacyShare = stable.kind === undefined && stable.shareId !== undefined;
      if (
        replay.userId !== input.userId
        || (replay.fingerprint !== fingerprint && !(legacyShare && replay.fingerprint === legacyFingerprint))
      ) {
        throw new DomainException(
          HttpStatus.CONFLICT,
          'IDEMPOTENCY_KEY_REUSED',
          'Idempotency key đã được dùng với payload khác.'
        );
      }
      if ((!legacyShare && stable.kind !== 'SHARE_CREATE') || !stable.shareId) {
        throw new DomainException(
          HttpStatus.CONFLICT,
          'IDEMPOTENCY_KEY_REUSED',
          'Idempotency key đã được dùng với payload khác.'
        );
      }
      const share = await this.prisma.share.findUnique({ where: { id: stable.shareId } });
      if (share) return this.toResponse(share);
      throw new DomainException(
        HttpStatus.CONFLICT,
        'IDEMPOTENCY_RESOURCE_MISSING',
        'Tài nguyên của yêu cầu idempotent không còn tồn tại.'
      );
    }
    if (replay) await this.prisma.idempotencyRecord.delete({ where: { key: replay.key } });

    const existing = await this.prisma.share.findUnique({
      where: {
        ownerId_clientMediaId_groupId: {
          ownerId: input.userId,
          clientMediaId: input.dto.clientMediaId,
          groupId: input.groupId
        }
      }
    });
    if (existing?.status === 'READY' && !existing.deletedAt) {
      try {
        await this.prisma.$transaction(async (database) => {
          await database.idempotencyRecord.create({
            data: {
              key: input.idempotencyKey,
              userId: input.userId,
              fingerprint,
              statusCode: HttpStatus.CREATED,
              response: { kind: 'SHARE_CREATE', shareId: existing.id } satisfies Prisma.InputJsonValue,
              expiresAt: new Date(Date.now() + 86_400_000)
            }
          });
        });
        return this.toResponse(existing);
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          const raced = await this.prisma.idempotencyRecord.findUnique({
            where: { key: input.idempotencyKey }
          });
          if (raced && raced.expiresAt > new Date() && raced.userId === input.userId) {
            const response = raced.response as { kind?: string; shareId?: string };
            if (raced.fingerprint === fingerprint && response.kind === 'SHARE_CREATE' && response.shareId) {
              const share = await this.prisma.share.findUnique({ where: { id: response.shareId } });
              if (share) return this.toResponse(share);
            }
          }
          throw new DomainException(
            HttpStatus.CONFLICT,
            'IDEMPOTENCY_KEY_REUSED',
            'Idempotency key đã được dùng với payload khác.'
          );
        }
        throw error;
      }
    }
    if (existing) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        'MEDIA_ALREADY_REMOVED',
        'Ảnh này đã được xử lý hoặc gỡ khỏi nhóm; không thể chia sẻ lại cùng mã ảnh.'
      );
    }

    let image: { data: Buffer; info: OutputInfo };
    let thumbnail: Buffer;
    try {
      const metadata = await sharp(input.file.buffer, { failOn: 'error', limitInputPixels: 40_000_000 }).metadata();
      if (metadata.format !== 'jpeg' && metadata.format !== 'webp') {
        throw new Error('Unsupported image format');
      }
      image = await sharp(input.file.buffer, { failOn: 'error', limitInputPixels: 40_000_000 })
        .rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 84, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });
      thumbnail = await sharp(image.data)
        .resize({ width: 360, height: 360, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 72, mozjpeg: true })
        .toBuffer();
    } catch {
      throw new DomainException(HttpStatus.BAD_REQUEST, 'MEDIA_INVALID_IMAGE', 'File tải lên không phải ảnh hợp lệ.');
    }

    const shareId = randomUUID();
    const objectKey = `groups/${input.groupId}/shares/${shareId}/image.jpg`;
    const thumbnailKey = `groups/${input.groupId}/shares/${shareId}/thumbnail.jpg`;
    try {
      await this.storage.put(objectKey, image.data, 'image/jpeg');
      await this.storage.put(thumbnailKey, thumbnail, 'image/jpeg');
    } catch {
      await Promise.allSettled([this.storage.delete(objectKey), this.storage.delete(thumbnailKey)]);
      throw new DomainException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'MEDIA_STORAGE_UNAVAILABLE',
        'Kho ảnh tạm thời không khả dụng.'
      );
    }

    try {
      const share = await this.prisma.$transaction(async (database) => {
        const created = await database.share.create({
          data: {
            id: shareId,
            groupId: input.groupId,
            ownerId: input.userId,
            clientMediaId: input.dto.clientMediaId,
            objectKey,
            thumbnailKey,
            mimeType: 'image/jpeg',
            byteSize: image.data.byteLength,
            width: image.info.width,
            height: image.info.height,
            capturedAt: new Date(input.dto.capturedAt),
            status: 'READY'
          }
        });
        await database.idempotencyRecord.create({
          data: {
            key: input.idempotencyKey,
            userId: input.userId,
            fingerprint,
            statusCode: 201,
            response: { kind: 'SHARE_CREATE', shareId } satisfies Prisma.InputJsonValue,
            expiresAt: new Date(Date.now() + 86_400_000)
          }
        });
        return created;
      });
      return this.toResponse(share);
    } catch (error) {
      await Promise.allSettled([this.storage.delete(objectKey), this.storage.delete(thumbnailKey)]);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const raced = await this.prisma.idempotencyRecord.findUnique({
          where: { key: input.idempotencyKey }
        });
        if (raced && raced.expiresAt > new Date() && raced.userId === input.userId) {
          const response = raced.response as { kind?: string; shareId?: string };
          if (raced.fingerprint === fingerprint && response.kind === 'SHARE_CREATE' && response.shareId) {
            const share = await this.prisma.share.findUnique({ where: { id: response.shareId } });
            if (share) return this.toResponse(share);
          }
        }
        throw new DomainException(
          HttpStatus.CONFLICT,
          'IDEMPOTENCY_KEY_REUSED',
          'Idempotency key đã được dùng với payload khác.'
        );
      }
      throw error;
    }
  }

  async list(userId: string, groupId: string): Promise<ShareResponse[]> {
    await this.groups.assertMember(userId, groupId);
    const shares = await this.prisma.share.findMany({
      where: { groupId, status: 'READY', deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    return Promise.all(shares.map((share) => this.toResponse(share)));
  }

  async mediaUrl(userId: string, groupId: string, shareId: string): Promise<{ url: string; expiresIn: number }> {
    await this.groups.assertMember(userId, groupId);
    const share = await this.prisma.share.findFirst({
      where: { id: shareId, groupId, status: 'READY', deletedAt: null }
    });
    if (!share?.objectKey) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'MEDIA_NOT_FOUND', 'Không tìm thấy ảnh.');
    }
    return {
      url: await this.storage.signedGetUrl(share.objectKey),
      expiresIn: this.config.get('SIGNED_URL_TTL_SECONDS', { infer: true })
    };
  }

  async remove(userId: string, groupId: string, shareId: string): Promise<{ deleted: true }> {
    const membership = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } }
    });
    if (!membership) {
      throw new DomainException(HttpStatus.FORBIDDEN, 'GROUP_NOT_MEMBER', 'Bạn không thuộc nhóm này.');
    }
    const share = await this.prisma.share.findFirst({
      where: { id: shareId, groupId, status: 'READY', deletedAt: null }
    });
    if (!share) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'MEDIA_NOT_FOUND', 'Không tìm thấy ảnh.');
    }
    if (share.ownerId !== userId && membership.role !== 'OWNER') {
      throw new DomainException(HttpStatus.FORBIDDEN, 'MEDIA_DELETE_FORBIDDEN', 'Bạn không có quyền gỡ ảnh này.');
    }

    await this.prisma.$transaction([
      this.prisma.share.update({
        where: { id: share.id },
        data: { status: 'DELETED', deletedAt: new Date() }
      }),
      this.prisma.auditLog.create({
        data: {
          actorId: userId,
          action: 'SHARE_DELETED',
          resourceType: 'Share',
          resourceId: share.id,
          metadata: { groupId, actorRole: membership.role, shareOwnerId: share.ownerId }
        }
      })
    ]);
    const keys = [share.objectKey, share.thumbnailKey].filter((key): key is string => Boolean(key));
    await Promise.allSettled(keys.map((key) => this.storage.delete(key)));
    return { deleted: true };
  }

  async report(
    userId: string,
    groupId: string,
    shareId: string,
    reason: string
  ): Promise<{ id: string; status: 'OPEN'; createdAt: Date }> {
    await this.groups.assertMember(userId, groupId);
    const share = await this.prisma.share.findFirst({
      where: { id: shareId, groupId, status: 'READY', deletedAt: null },
      select: { id: true }
    });
    if (!share) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'MEDIA_NOT_FOUND', 'Không tìm thấy ảnh.');
    }
    const report = await this.prisma.report.upsert({
      where: { shareId_reporterId: { shareId, reporterId: userId } },
      update: { reason: reason.trim(), status: 'OPEN', resolvedAt: null },
      create: { shareId, reporterId: userId, reason: reason.trim() }
    });
    return { id: report.id, status: 'OPEN', createdAt: report.createdAt };
  }

  private async toResponse(share: Share): Promise<ShareResponse> {
    if (!share.thumbnailKey) {
      throw new DomainException(HttpStatus.CONFLICT, 'MEDIA_NOT_READY', 'Ảnh chưa xử lý xong.');
    }
    return {
      id: share.id,
      groupId: share.groupId,
      ownerId: share.ownerId,
      clientMediaId: share.clientMediaId,
      status: 'ready',
      width: share.width,
      height: share.height,
      thumbnailUrl: await this.storage.signedGetUrl(share.thumbnailKey),
      createdAt: share.createdAt
    };
  }
}
