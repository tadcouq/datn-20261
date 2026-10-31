import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller';

const up = async () => undefined;
const down = async () => { throw new Error('down'); };

function controller(checks: { database?: () => Promise<unknown>; redis?: () => Promise<unknown>; storage?: () => Promise<unknown> }) {
  return new HealthController(
    { $queryRaw: checks.database ?? up } as any,
    { ping: checks.redis ?? up } as any,
    { ping: checks.storage ?? up } as any
  );
}

describe('HealthController.ready', () => {
  it('reports database, redis and object storage when all are up', async () => {
    assert.deepEqual(await controller({}).ready(), {
      status: 'ready',
      checks: { database: 'up', redis: 'up', storage: 'up' }
    });
  });

  for (const dependency of ['database', 'redis', 'storage'] as const) {
    it(`returns 503 when ${dependency} is down`, async () => {
      await assert.rejects(
        controller({ [dependency]: down }).ready(),
        (error: unknown) => error instanceof ServiceUnavailableException
          && JSON.stringify(error.getResponse()).includes(dependency)
      );
    });
  }
});
