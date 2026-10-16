import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { DomainException } from '../common/domain.exception';
import type { Environment } from '../config/env';
import type { AccessTokenPayload } from './auth.types';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Environment, true>,
    private readonly prisma: PrismaService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) {
      throw new DomainException(HttpStatus.UNAUTHORIZED, 'AUTH_REQUIRED', 'Bạn cần đăng nhập.');
    }
    try {
      const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        secret: this.config.get('JWT_ACCESS_SECRET', { infer: true })
      });
      if (payload.type !== 'access') throw new Error('Invalid token type');
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, deletedAt: true }
      });
      if (!user || user.deletedAt) throw new Error('User no longer exists');
      request.user = { id: payload.sub, email: payload.email };
      return true;
    } catch {
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        'AUTH_ACCESS_EXPIRED',
        'Access token không hợp lệ hoặc đã hết hạn.'
      );
    }
  }
}
