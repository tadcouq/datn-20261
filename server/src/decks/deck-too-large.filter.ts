import { ArgumentsHost, Catch, HttpStatus, PayloadTooLargeException } from '@nestjs/common';
import { ApiExceptionFilter } from '../common/http-exception.filter';
import { DomainException } from '../common/domain.exception';

/** Multer rejects oversize uploads before the service runs; keep the contract code. */
@Catch(PayloadTooLargeException)
export class DeckTooLargeFilter extends ApiExceptionFilter {
  override catch(_exception: PayloadTooLargeException, host: ArgumentsHost): void {
    super.catch(
      new DomainException(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'DECK_TOO_LARGE',
        'Tài liệu vượt giới hạn dung lượng.'
      ),
      host
    );
  }
}
