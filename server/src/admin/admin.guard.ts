import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DomainException } from '../common/domain.exception';
import type { Environment } from '../config/env';

/** True when `email` is listed in ADMIN_EMAILS (comma-separated, case-insensitive). */
export function isAdminEmail(adminEmails: string, email: string | null | undefined): boolean {
  if (!email) return false;
  return adminEmails.split(',').map((entry) => entry.trim().toLowerCase()).filter(Boolean).includes(email.toLowerCase());
}

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Environment, true>) {}

  canActivate(context: ExecutionContext): boolean {
    const user = context.switchToHttp().getRequest<Express.Request>().user;
    if (!user || !isAdminEmail(this.config.get('ADMIN_EMAILS', { infer: true }), user.email)) {
      throw new DomainException(HttpStatus.FORBIDDEN, 'ADMIN_REQUIRED', 'Chỉ quản trị hệ thống được truy cập.');
    }
    return true;
  }
}
