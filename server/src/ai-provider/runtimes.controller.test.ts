import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RuntimesController } from './runtimes.controller';

const user = { id: 'u', email: 'member@example.com' } as any;
const gate = (access: { offered: boolean; optedIn: boolean }) => ({
  isAdmin: () => false,
  access: async () => access,
  readiness: async () => ({ status: 'ready', version: '2.1.0', message: null })
}) as any;

const runtimes = (id = 'CLAUDE_CLI', status = 'ready') => ({ active: async () => ({ id, label: 'Claude Agent', readiness: async () => ({ status }) }) }) as any;

describe('RuntimesController', () => {
  it('offers nothing to a member while the host switch is off', async () => {
    assert.deepEqual(await new RuntimesController(gate({ offered: false, optedIn: true }), runtimes()).list(user), {});
  });

  it('offers Claude Agent with the member opt-in once the host opens it', async () => {
    const result: any = await new RuntimesController(gate({ offered: true, optedIn: false }), runtimes()).list(user);
    assert.equal(result.claudeAgent.status, 'ready');
    assert.equal(result.claudeAgent.optedIn, false);
  });

  it('adds the host default tutor runtime next to claudeAgent', async () => {
    const result: any = await new RuntimesController(gate({ offered: true, optedIn: true }), runtimes('CODEX_CLI', 'not-authenticated')).list(user);
    assert.equal(result.claudeAgent.status, 'ready');
    assert.deepEqual(result.tutor, { runtime: 'CODEX_CLI', label: 'Claude Agent', status: 'not-authenticated', optedIn: true });
  });
});
