import assert from 'node:assert/strict';
import { it } from 'node:test';
import { classifyDeckUploadError, deckUploadRetryAt } from './deck-upload-policy';

it('blocks validation and authorization failures but retries server, rate-limit, and network failures', () => {
  for (const status of [400, 401, 403, 404, 409, 413, 415, 422]) {
    assert.equal(classifyDeckUploadError({ status }), 'blocked');
  }
  for (const status of [408, 425, 429, 500, 503]) {
    assert.equal(classifyDeckUploadError({ status }), 'retryable');
  }
  assert.equal(classifyDeckUploadError(new TypeError('Network request failed')), 'retryable');
});

it('uses capped exponential retry delays based on the completed attempt count', () => {
  const now = Date.parse('2026-10-31T00:00:00.000Z');
  assert.equal(deckUploadRetryAt(1, now), '2026-10-31T00:00:10.000Z');
  assert.equal(deckUploadRetryAt(3, now), '2026-10-31T00:00:40.000Z');
  assert.equal(deckUploadRetryAt(20, now), '2026-10-31T01:00:00.000Z');
});
