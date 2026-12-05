import { Controller, Get, HttpStatus, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { DomainException } from '../common/domain.exception';
import type { Environment } from '../config/env';
import { verifyMedia } from './media-url';
import { StorageService } from './storage.service';

/**
 * GET /media?k&e&s: a stored image behind a signed, short-lived link (no Authorization header, so an
 * <Image> can load it). Not rate limited: a page asks for many thumbnails at once, and a forged link
 * is refused by the signature check before storage is touched.
 */
@Controller('media')
@SkipThrottle()
export class MediaController {
  constructor(
    private readonly storage: StorageService,
    private readonly config: ConfigService<Environment, true>
  ) {}

  @Get()
  async get(@Query() query: Record<string, unknown>, @Res() response: Response): Promise<void> {
    const key = verifyMedia(query, this.config.get('JWT_ACCESS_SECRET', { infer: true }));
    if (!key) throw new DomainException(HttpStatus.FORBIDDEN, 'MEDIA_LINK_INVALID', 'Liên kết ảnh đã hết hạn hoặc không hợp lệ.');
    let object: Awaited<ReturnType<StorageService['stream']>>;
    try {
      object = await this.storage.stream(key);
    } catch (error) {
      if ((error as { name?: string }).name === 'NoSuchKey') throw new DomainException(HttpStatus.NOT_FOUND, 'MEDIA_NOT_FOUND', 'Không tìm thấy ảnh.');
      throw error;
    }
    response.setHeader('Content-Type', object.contentType ?? 'application/octet-stream');
    response.setHeader('Cache-Control', `private, max-age=${this.config.get('SIGNED_URL_TTL_SECONDS', { infer: true })}`);
    object.body.pipe(response);
  }
}
