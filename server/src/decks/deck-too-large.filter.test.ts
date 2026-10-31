import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PayloadTooLargeException } from '@nestjs/common';
import { DeckTooLargeFilter } from './deck-too-large.filter';

describe('DeckTooLargeFilter', () => {
  it('maps Multer file-size rejections to DECK_TOO_LARGE', () => {
    let status = 0;
    let body: any;
    const response = {
      status(code: number) { status = code; return this; },
      json(payload: unknown) { body = payload; }
    };
    const host = {
      switchToHttp: () => ({ getRequest: () => ({ id: 'trace' }), getResponse: () => response })
    };

    new DeckTooLargeFilter().catch(new PayloadTooLargeException('File too large'), host as any);

    assert.equal(status, 413);
    assert.equal(body.error.code, 'DECK_TOO_LARGE');
    assert.equal(body.traceId, 'trace');
  });
});
