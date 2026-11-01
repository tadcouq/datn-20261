import assert from 'node:assert/strict';
import { it } from 'node:test';
import { classifyDeckUploadError, deckUploadRetryAt, resumeFailedQueueJobs } from './deck-upload-policy';

it('blocks validation and permission failures but retries server, rate-limit, and network failures', () => {
  for (const status of [400, 403, 404, 409, 413, 415, 422]) {
    assert.equal(classifyDeckUploadError({ status }), 'blocked');
  }
  for (const status of [408, 425, 429, 500, 503]) {
    assert.equal(classifyDeckUploadError({ status }), 'retryable');
  }
  assert.equal(classifyDeckUploadError(new TypeError('Network request failed')), 'retryable');
});

it('treats 401 as an auth pause instead of a permanent block', () => {
  assert.equal(classifyDeckUploadError({ status: 401 }), 'auth');
});

it('uses capped exponential retry delays based on the completed attempt count', () => {
  const now = Date.parse('2026-10-31T00:00:00.000Z');
  assert.equal(deckUploadRetryAt(1, now), '2026-10-31T00:00:10.000Z');
  assert.equal(deckUploadRetryAt(3, now), '2026-10-31T00:00:40.000Z');
  assert.equal(deckUploadRetryAt(20, now), '2026-10-31T01:00:00.000Z');
});

it('makes failed deck uploads and capture syncs due immediately after sign-in', async () => {
  const calls: { sql: string; params: string[] }[] = [];
  await resumeFailedQueueJobs(
    { runAsync: async (sql, ...params) => { calls.push({ sql, params }); } },
    '2026-11-01T00:00:00.000Z'
  );
  const [deckCall, captureCall] = calls;
  assert.equal(calls.length, 2);
  assert.match(deckCall?.sql ?? '', /deck_upload_jobs[\s\S]*status = 'failed'/);
  assert.match(captureCall?.sql ?? '', /capture_jobs[\s\S]*sync_status = 'failed' OR confirm_pending = 1/);
  assert.ok(calls.every((call) => !/blocked/.test(call.sql)));
  assert.deepEqual(deckCall?.params, ['2026-11-01T00:00:00.000Z', '2026-11-01T00:00:00.000Z']);
});
