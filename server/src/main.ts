import { randomUUID } from 'node:crypto';
import { HttpStatus, RequestMethod, ValidationPipe, type ValidationError } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NextFunction, Request, Response } from 'express';
import { ADMIN_WEB_PATHS } from './admin/web/admin-web.controller';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/http-exception.filter';
import { DomainException } from './common/domain.exception';
import { SuccessInterceptor } from './common/success.interceptor';
import type { Environment } from './config/env';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService<Environment, true>);
  if (config.get('NODE_ENV', { infer: true }) === 'production') {
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
  }
  const origins = config.get('CORS_ORIGINS', { infer: true })
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  app.use((request: Request, response: Response, next: NextFunction) => {
    const suppliedId = request.header('X-Request-Id');
    request.id = suppliedId && suppliedId.length <= 128 ? suppliedId : randomUUID();
    response.setHeader('X-Request-Id', request.id);
    next();
  });
  app.enableCors({
    origin(
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void
    ) {
      if (!origin || origins.includes(origin)) return callback(null, true);
      return callback(new Error(`CORS origin not allowed: ${origin}`), false);
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
    credentials: false,
    maxAge: 600
  });
  app.setGlobalPrefix(config.get('API_PREFIX', { infer: true }), {
    exclude: [
      { path: 'status', method: RequestMethod.GET },
      { path: 'status.json', method: RequestMethod.GET },
      ...ADMIN_WEB_PATHS.map((path) => ({ path, method: RequestMethod.GET }))
    ]
  });
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory(errors: ValidationError[]) {
      const details = errors.flatMap((error) =>
        Object.values(error.constraints ?? {}).map((reason) => ({ field: error.property, reason }))
      );
      return new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'VALIDATION_FAILED',
        'Dữ liệu không hợp lệ.',
        details
      );
    }
  }));
  app.useGlobalInterceptors(new SuccessInterceptor());
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableShutdownHooks();

  await app.listen(config.get('PORT', { infer: true }), '0.0.0.0');
}

void bootstrap();
