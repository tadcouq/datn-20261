import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor
} from '@nestjs/common';
import type { Request } from 'express';
import { map, type Observable } from 'rxjs';

export interface SuccessEnvelope<T> {
  data: T;
  traceId: string;
}

@Injectable()
export class SuccessInterceptor<T>
  implements NestInterceptor<T, SuccessEnvelope<T>>
{
  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<SuccessEnvelope<T>> {
    const request = context.switchToHttp().getRequest<Request>();
    return next.handle().pipe(
      map((data) => ({
        data,
        traceId: request.id
      }))
    );
  }
}
