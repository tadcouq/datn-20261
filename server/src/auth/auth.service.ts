import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import { DomainException } from '../common/domain.exception';
import type { Environment } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import type { LoginDto, RegisterDto } from './auth.dto';
import type { AccessTokenPayload, AuthTokens } from './auth.types';
import { StorageService } from '../storage/storage.service';

function digestToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function durationSeconds(value: string): number {
  const amount = Number.parseInt(value.slice(0, -1), 10);
  const unit = value.at(-1);
  const multiplier = unit === 'd' ? 86_400 : unit === 'h' ? 3_600 : unit === 'm' ? 60 : 1;
  return amount * multiplier;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Environment, true>,
    private readonly storage: StorageService
  ) {}

  async register(input: RegisterDto): Promise<AuthTokens> {
    const email = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new DomainException(HttpStatus.CONFLICT, 'AUTH_EMAIL_EXISTS', 'Email đã được sử dụng.');
    }

    try {
      const user = await this.prisma.user.create({
        data: {
          email,
          displayName: input.displayName.trim(),
          passwordHash: await hash(input.password, 12)
        }
      });
      return this.createTokenPair(user, randomUUID());
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === 'P2002') {
        throw new DomainException(HttpStatus.CONFLICT, 'AUTH_EMAIL_EXISTS', 'Email đã được sử dụng.');
      }
      throw error;
    }
  }

  async login(input: LoginDto): Promise<AuthTokens> {
    const email = input.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.deletedAt || !(await compare(input.password, user.passwordHash))) {
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        'AUTH_INVALID_CREDENTIALS',
        'Email hoặc mật khẩu không đúng.'
      );
    }
    return this.createTokenPair(user, randomUUID());
  }

  async refresh(refreshToken: string): Promise<AuthTokens> {
    const session = await this.prisma.session.findFirst({
      where: { tokenHash: digestToken(refreshToken) },
      include: { user: true }
    });
    if (!session) {
      throw new DomainException(HttpStatus.UNAUTHORIZED, 'AUTH_REFRESH_INVALID', 'Phiên đăng nhập không hợp lệ.');
    }
    if (session.revokedAt) {
      await this.revokeFamily(session.familyId);
      throw new DomainException(HttpStatus.UNAUTHORIZED, 'AUTH_REFRESH_REUSED', 'Phiên đăng nhập đã bị thu hồi.');
    }
    if (session.expiresAt <= new Date() || session.user.deletedAt) {
      throw new DomainException(HttpStatus.UNAUTHORIZED, 'AUTH_REFRESH_EXPIRED', 'Phiên đăng nhập đã hết hạn.');
    }

    return this.rotateTokenPair(session.id, session.familyId, session.user);
  }

  async logout(refreshToken: string): Promise<{ revoked: true }> {
    await this.prisma.session.updateMany({
      where: { tokenHash: digestToken(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() }
    });
    return { revoked: true };
  }

  async deleteAccount(userId: string, password: string): Promise<{ deleted: true }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt || !(await compare(password, user.passwordHash))) {
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        'AUTH_PASSWORD_INVALID',
        'Mật khẩu xác nhận không đúng.'
      );
    }
    const shares = await this.prisma.share.findMany({
      where: { OR: [{ ownerId: userId }, { group: { ownerId: userId } }] },
      select: { objectKey: true, thumbnailKey: true }
    });
    const keys = shares.flatMap((share) => [share.objectKey, share.thumbnailKey])
      .filter((key): key is string => Boolean(key));
    try {
      await Promise.all(keys.map((key) => this.storage.delete(key)));
      // Deck sources, rendered slides and thumbnails all live under the
      // owner's prefix (FR-22: deleting the account deletes its documents).
      await this.storage.deletePrefix(`users/${userId}/`);
    } catch {
      throw new DomainException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'ACCOUNT_DELETE_STORAGE_UNAVAILABLE',
        'Chưa thể xóa an toàn dữ liệu ảnh. Vui lòng thử lại.'
      );
    }
    await this.prisma.$transaction(async (database) => {
      await database.group.deleteMany({ where: { ownerId: userId } });
      await database.user.delete({ where: { id: userId } });
    });
    return { deleted: true };
  }

  private async rotateTokenPair(
    previousSessionId: string,
    familyId: string,
    user: { id: string; email: string; displayName: string | null }
  ): Promise<AuthTokens> {
    const refreshToken = randomBytes(48).toString('base64url');
    const refreshSeconds = durationSeconds(this.config.get('JWT_REFRESH_TTL', { infer: true }));

    try {
      await this.prisma.$transaction(async (database) => {
        const claimed = await database.session.updateMany({
          where: { id: previousSessionId, revokedAt: null },
          data: { revokedAt: new Date() }
        });
        if (claimed.count !== 1) throw new Error('REFRESH_RACE');

        const created = await database.session.create({
          data: {
            userId: user.id,
            familyId,
            tokenHash: digestToken(refreshToken),
            expiresAt: new Date(Date.now() + refreshSeconds * 1000)
          }
        });
        await database.session.update({
          where: { id: previousSessionId },
          data: { replacedById: created.id }
        });
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'REFRESH_RACE') {
        await this.revokeFamily(familyId);
        throw new DomainException(HttpStatus.UNAUTHORIZED, 'AUTH_REFRESH_REUSED', 'Phiên đăng nhập đã bị thu hồi.');
      }
      throw error;
    }

    return this.buildTokenResponse(user, refreshToken);
  }

  private async createTokenPair(
    user: { id: string; email: string; displayName: string | null },
    familyId: string
  ): Promise<AuthTokens> {
    const refreshToken = randomBytes(48).toString('base64url');
    const refreshSeconds = durationSeconds(this.config.get('JWT_REFRESH_TTL', { infer: true }));
    await this.prisma.session.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash: digestToken(refreshToken),
        expiresAt: new Date(Date.now() + refreshSeconds * 1000)
      }
    });
    return this.buildTokenResponse(user, refreshToken);
  }

  private async buildTokenResponse(
    user: { id: string; email: string; displayName: string | null },
    refreshToken: string
  ): Promise<AuthTokens> {
    const accessSeconds = durationSeconds(this.config.get('JWT_ACCESS_TTL', { infer: true }));
    const payload: AccessTokenPayload = { sub: user.id, email: user.email, type: 'access' };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
      expiresIn: accessSeconds
    });
    return {
      accessToken,
      refreshToken,
      expiresIn: accessSeconds,
      tokenType: 'Bearer',
      user: { id: user.id, email: user.email, displayName: user.displayName }
    };
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() }
    });
  }
}
