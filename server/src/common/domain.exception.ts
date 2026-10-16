import { HttpException, type HttpStatus } from '@nestjs/common';

export interface ErrorDetail {
  field?: string;
  reason: string;
}

export class DomainException extends HttpException {
  constructor(
    status: HttpStatus,
    code: string,
    message: string,
    details?: ErrorDetail[]
  ) {
    super({ code, message, ...(details ? { details } : {}) }, status);
  }
}
