import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RuntimesController } from './runtimes.controller';

const user = { id: 'u', email: 'member@example.com' } as any;
const gate = (access: { offered: boolean; optedIn: boolean }) => ({
  isAdmin: () => false,
  access: async () => access,
  readiness: async () => ({ status: 'ready', version: '2.1.0', message: null })
}) as any;

describe('RuntimesController', () => {
  it('offers nothing to a member while the host switch is off', async () => {
    assert.deepEqual(await new RuntimesController(gate({ offered: false, optedIn: true })).list(user), {});
  });

  it('offers Claude Agent with the member opt-in once the host opens it', async () => {
    const result: any = await new RuntimesController(gate({ offered: true, optedIn: false })).list(user);
    assert.equal(result.claudeAgent.status, 'ready');
    assert.equal(result.claudeAgent.optedIn, false);
  });
});
