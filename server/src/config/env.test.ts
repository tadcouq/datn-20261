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
  });

  it('rejects short JWT secrets', () => {
    assert.throws(
      () => validateEnvironment({ ...validEnvironment, JWT_ACCESS_SECRET: 'short' }),
      /JWT_ACCESS_SECRET/
    );
  });
});
