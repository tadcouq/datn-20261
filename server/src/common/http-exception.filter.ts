import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  type ExceptionFilter
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    const status = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const body = exception instanceof HttpException ? exception.getResponse() : undefined;

    const structured = typeof body === 'object' && body !== null ? body : undefined;
    const message = structured && 'message' in structured
      ? structured.message
      : status === 429
        ? 'Bạn gửi quá nhiều request. Vui lòng thử lại sau.'
        : status === 500
          ? 'Đã xảy ra lỗi nội bộ.'
          : 'Request không hợp lệ.';
    const code = structured && 'code' in structured && typeof structured.code === 'string'
      ? structured.code
      : status === 429
        ? 'RATE_LIMITED'
      : status === 500
        ? 'INTERNAL_ERROR'
        : status === 422 || status === 400
          ? 'VALIDATION_FAILED'
          : `HTTP_${status}`;
    const details = structured && 'details' in structured ? structured.details : undefined;

    response.status(status).json({
      error: {
        code,
        message,
        ...(details ? { details } : {})
      },
      traceId: request.id
    });
  }
}
