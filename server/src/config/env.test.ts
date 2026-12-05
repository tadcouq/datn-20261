import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateEnvironment } from './env';

const validEnvironment = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/studysnap',
  REDIS_URL: 'redis://localhost:6379/0',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  S3_ENDPOINT: 'http://localhost:19000',
  S3_PUBLIC_ENDPOINT: 'http://localhost:19000',
  S3_BUCKET: 'studysnap-media',
  S3_ACCESS_KEY: 'studysnap',
  S3_SECRET_KEY: 'studysnap_minio_dev_only'
};

describe('validateEnvironment', () => {
  it('applies safe development defaults', () => {
    const environment = validateEnvironment(validEnvironment);
    assert.equal(environment.PORT, 3000);
    assert.equal(environment.API_PREFIX, 'v1');
    assert.equal(environment.SIGNED_URL_TTL_SECONDS, 300);
    assert.equal(environment.MAX_DECK_UPLOAD_BYTES, 50 * 1024 * 1024);
    assert.equal(environment.MAX_DECK_PAGES, 200);
    assert.equal(environment.MATCH_MIN_OCR_CHARACTERS, 15);
    assert.equal(environment.JOB_MAX_ATTEMPTS, 3);
    assert.equal(environment.DECK_WORKER_CONCURRENCY, 1);
    assert.equal(environment.DECK_TOOL_TIMEOUT_MS, 120_000);
    assert.equal(environment.MAX_COURSE_WEEKS, 20);
  });

  it('keeps the Claude Agent runtime off with safe defaults', () => {
    const environment = validateEnvironment(validEnvironment);
    assert.equal(environment.CLAUDE_AGENT_ENABLED, false);
    assert.equal(environment.CLAUDE_BIN, 'claude');
    assert.equal(environment.CLAUDE_CLI_MIN_VERSION, '2.1.300');
    assert.equal(environment.CLAUDE_CLI_MODEL, 'sonnet');
    assert.equal(environment.CLAUDE_PROBE_TIMEOUT_MS, 30_000);
    assert.equal(environment.CLAUDE_TURN_TIMEOUT_MS, 300_000);
    assert.equal(environment.CLAUDE_IDLE_MS, 600_000);
    assert.equal(environment.TUTOR_CONTEXT_MAX_CHARS, 60_000);
  });

  it('treats an empty STATUS_PAGE_TOKEN as unset and rejects short tokens', () => {
    assert.equal(validateEnvironment({ ...validEnvironment, STATUS_PAGE_TOKEN: '' }).STATUS_PAGE_TOKEN, undefined);
    assert.throws(() => validateEnvironment({ ...validEnvironment, STATUS_PAGE_TOKEN: 'short' }), /STATUS_PAGE_TOKEN/);
  });

  it('rejects short JWT secrets', () => {
    assert.throws(
      () => validateEnvironment({ ...validEnvironment, JWT_ACCESS_SECRET: 'short' }),
      /JWT_ACCESS_SECRET/
    );
  });
});
