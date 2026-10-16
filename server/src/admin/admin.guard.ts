import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DomainException } from '../common/domain.exception';
import type { Environment } from '../config/env';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Environment, true>) {}

  canActivate(context: ExecutionContext): boolean {
    const user = context.switchToHttp().getRequest<Express.Request>().user;
    const admins = this.config.get('ADMIN_EMAILS', { infer: true })
      .split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);
    if (!user || !admins.includes(user.email.toLowerCase())) {
      throw new DomainException(HttpStatus.FORBIDDEN, 'ADMIN_REQUIRED', 'Chỉ quản trị hệ thống được truy cập.');
    }
    return true;
  }
}
