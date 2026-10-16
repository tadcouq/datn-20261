import { createHash, randomBytes } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { DomainException } from '../common/domain.exception';
import type { Environment } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

function codeHash(code: string): string {
  return createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
}

export interface GroupSummary {
  id: string;
  name: string;
  role: 'OWNER' | 'MEMBER';
  memberCount: number;
  createdAt: Date;
}

export interface GroupMemberSummary {
  id: string;
  displayName: string | null;
  email: string;
  role: 'OWNER' | 'MEMBER';
  joinedAt: Date;
}

@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Environment, true>,
    private readonly storage: StorageService
  ) {}

  async list(userId: string): Promise<GroupSummary[]> {
    const memberships = await this.prisma.groupMember.findMany({
      where: { userId },
      include: { group: { include: { _count: { select: { members: true } } } } },
      orderBy: { joinedAt: 'desc' }
    });
    return memberships.map(({ group, role }) => ({
      id: group.id,
      name: group.name,
      role,
      memberCount: group._count.members,
      createdAt: group.createdAt
    }));
  }

  async create(userId: string, name: string): Promise<GroupSummary> {
    const group = await this.prisma.group.create({
      data: {
        name: name.trim(),
        ownerId: userId,
        members: { create: { userId, role: 'OWNER' } }
      },
      include: { _count: { select: { members: true } } }
    });
    return {
      id: group.id,
      name: group.name,
      role: 'OWNER',
      memberCount: group._count.members,
      createdAt: group.createdAt
    };
  }

  async createInvite(userId: string, groupId: string): Promise<{ code: string; expiresAt: Date }> {
    const membership = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } }
    });
    if (membership?.role !== 'OWNER') {
      throw new DomainException(HttpStatus.FORBIDDEN, 'GROUP_OWNER_REQUIRED', 'Chỉ chủ nhóm được tạo mã mời.');
    }

    const code = randomBytes(9).toString('base64url').toUpperCase();
    const expiresAt = new Date(
      Date.now() + this.config.get('INVITE_TTL_HOURS', { infer: true }) * 3_600_000
    );
    await this.prisma.invite.create({
      data: { groupId, codeHash: codeHash(code), expiresAt }
    });
    return { code, expiresAt };
  }

  async join(userId: string, code: string): Promise<GroupSummary> {
    const invite = await this.prisma.invite.findUnique({
      where: { codeHash: codeHash(code) },
      include: { group: true }
    });
    if (!invite || invite.revokedAt || invite.expiresAt <= new Date()) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'GROUP_INVITE_INVALID', 'Mã mời không hợp lệ hoặc đã hết hạn.');
    }

    const maxMembers = this.config.get('MAX_GROUP_MEMBERS', { infer: true });
    await this.prisma.$transaction(async (database) => {
      const existing = await database.groupMember.findUnique({
        where: { groupId_userId: { groupId: invite.groupId, userId } }
      });
      if (existing) return;
      const memberCount = await database.groupMember.count({ where: { groupId: invite.groupId } });
      if (memberCount >= maxMembers) {
        throw new DomainException(HttpStatus.CONFLICT, 'GROUP_FULL', 'Nhóm đã đủ thành viên.');
      }
      await database.groupMember.create({ data: { groupId: invite.groupId, userId } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    const memberCount = await this.prisma.groupMember.count({ where: { groupId: invite.groupId } });
    return {
      id: invite.group.id,
      name: invite.group.name,
      role: invite.group.ownerId === userId ? 'OWNER' : 'MEMBER',
      memberCount,
      createdAt: invite.group.createdAt
    };
  }

  async assertMember(userId: string, groupId: string): Promise<void> {
    const membership = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { userId: true }
    });
    if (!membership) {
      throw new DomainException(HttpStatus.FORBIDDEN, 'GROUP_NOT_MEMBER', 'Bạn không thuộc nhóm này.');
    }
  }

  async listMembers(userId: string, groupId: string): Promise<GroupMemberSummary[]> {
    await this.assertMember(userId, groupId);
    const members = await this.prisma.groupMember.findMany({
      where: { groupId },
      include: { user: true },
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }]
    });
    return members.map((member) => ({
      id: member.userId,
      displayName: member.user.displayName,
      email: member.user.email,
      role: member.role,
      joinedAt: member.joinedAt
    }));
  }

  async revokeInvites(userId: string, groupId: string): Promise<{ revoked: number }> {
    await this.assertOwner(userId, groupId);
    const result = await this.prisma.invite.updateMany({
      where: { groupId, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { revokedAt: new Date() }
    });
    return { revoked: result.count };
  }

  async leave(userId: string, groupId: string): Promise<{ left: true }> {
    const membership = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } }
    });
    if (!membership) throw new DomainException(HttpStatus.FORBIDDEN, 'GROUP_NOT_MEMBER', 'Bạn không thuộc nhóm này.');
    if (membership.role === 'OWNER') {
      throw new DomainException(HttpStatus.CONFLICT, 'GROUP_OWNER_CANNOT_LEAVE', 'Chủ nhóm phải giải tán nhóm thay vì rời nhóm.');
    }
    await this.removeMemberData(groupId, userId, userId, 'GROUP_LEFT');
    return { left: true };
  }

  async removeMember(userId: string, groupId: string, memberId: string): Promise<{ removed: true }> {
    await this.assertOwner(userId, groupId);
    if (userId === memberId) {
      throw new DomainException(HttpStatus.CONFLICT, 'GROUP_OWNER_CANNOT_REMOVE_SELF', 'Chủ nhóm không thể tự xóa khỏi nhóm.');
    }
    const target = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: memberId } }
    });
    if (!target) throw new DomainException(HttpStatus.NOT_FOUND, 'GROUP_MEMBER_NOT_FOUND', 'Không tìm thấy thành viên.');
    await this.removeMemberData(groupId, memberId, userId, 'GROUP_MEMBER_REMOVED');
    return { removed: true };
  }

  async removeGroup(userId: string, groupId: string): Promise<{ deleted: true }> {
    await this.assertOwner(userId, groupId);
    const shares = await this.prisma.share.findMany({
      where: { groupId },
      select: { objectKey: true, thumbnailKey: true }
    });
    await this.deleteStorageObjects(shares);
    await this.prisma.$transaction(async (database) => {
      await database.group.delete({ where: { id: groupId } });
      await database.auditLog.create({
        data: { actorId: userId, action: 'GROUP_DELETED', resourceType: 'Group', resourceId: groupId }
      });
    });
    return { deleted: true };
  }

  private async assertOwner(userId: string, groupId: string): Promise<void> {
    const membership = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } }
    });
    if (membership?.role !== 'OWNER') {
      throw new DomainException(HttpStatus.FORBIDDEN, 'GROUP_OWNER_REQUIRED', 'Chỉ chủ nhóm được thực hiện thao tác này.');
    }
  }

  private async removeMemberData(
    groupId: string,
    memberId: string,
    actorId: string,
    action: string
  ): Promise<void> {
    const shares = await this.prisma.share.findMany({
      where: { groupId, ownerId: memberId },
      select: { objectKey: true, thumbnailKey: true }
    });
    await this.deleteStorageObjects(shares);
    await this.prisma.$transaction(async (database) => {
      await database.share.deleteMany({ where: { groupId, ownerId: memberId } });
      await database.groupMember.delete({ where: { groupId_userId: { groupId, userId: memberId } } });
      await database.auditLog.create({
        data: {
          actorId,
          action,
          resourceType: 'GroupMember',
          resourceId: `${groupId}:${memberId}`,
          metadata: { groupId, memberId }
        }
      });
    });
  }

  private async deleteStorageObjects(
    shares: Array<{ objectKey: string | null; thumbnailKey: string | null }>
  ): Promise<void> {
    const keys = shares.flatMap((share) => [share.objectKey, share.thumbnailKey])
      .filter((key): key is string => Boolean(key));
    try {
      await Promise.all(keys.map((key) => this.storage.delete(key)));
    } catch {
      throw new DomainException(HttpStatus.SERVICE_UNAVAILABLE, 'MEDIA_STORAGE_UNAVAILABLE', 'Kho ảnh tạm thời không khả dụng.');
    }
  }
}
