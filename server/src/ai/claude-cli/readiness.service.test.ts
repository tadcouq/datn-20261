import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ClaudeReadinessService, type ReadinessOptions } from './readiness.service';
import { fakeCli, type FakeStep } from './testing/fake-cli';

function service(overrides: Partial<ReadinessOptions> & { steps?: FakeStep[] } = {}) {
  const fake = fakeCli(overrides.steps ?? [{ expectUser: true }, { say: 'OK' }, { result: { text: 'OK' } }]);
  let versionCalls = 0;
  const options: ReadinessOptions = {
    enabled: true,
    bin: fake.bin,
    binArgs: fake.binArgs,
    minVersion: '2.1.300',
    model: 'haiku',
    probeTimeoutMs: 5000,
    env: { PATH: process.env.PATH },
    runVersion: async () => { versionCalls++; return '2.1.311 (Claude Code)'; },
    ...overrides
  };
  return { readiness: new ClaudeReadinessService(options), versionCalls: () => versionCalls };
}

describe('ClaudeReadinessService', () => {
  it('reports disabled without touching the CLI', async () => {
    const { readiness, versionCalls } = service({ enabled: false });
    assert.equal((await readiness.get()).status, 'disabled');
    assert.equal(versionCalls(), 0);
  });

  it('reports a missing binary', async () => {
    const { readiness } = service({ runVersion: async () => null });
    const result = await readiness.get();
    assert.equal(result.status, 'not-installed');
    assert.equal(result.version, null);
  });

  it('asks for an update below the minimum version', async () => {
    const { readiness } = service({ runVersion: async () => '1.0.0 (Claude Code)' });
    const result = await readiness.get();
    assert.equal(result.status, 'update-required');
    assert.equal(result.version, '1.0.0');
    assert.equal(result.minVersion, '2.1.300');
  });

  it('detects a logged-out CLI from the probe', async () => {
    const { readiness } = service({ steps: [{ expectUser: true }, { authFail: true }] });
    assert.equal((await readiness.get()).status, 'not-authenticated');
  });

  it('is ready after a successful probe and caches the verdict', async () => {
    const { readiness, versionCalls } = service();
    const first = await readiness.get();
    assert.equal(first.status, 'ready');
    assert.equal(first.version, '2.1.311');
    assert.equal(first.authSource, 'cli-login');
    await readiness.get();
    assert.equal(versionCalls(), 1);
    await readiness.get(true);
    assert.equal(versionCalls(), 2);
    readiness.invalidate();
    await readiness.get();
    assert.equal(versionCalls(), 3);
  });

  it('runs one probe for concurrent callers', async () => {
    const { readiness, versionCalls } = service();
    await Promise.all([readiness.get(), readiness.get(), readiness.get()]);
    assert.equal(versionCalls(), 1);
  });

  it('reports an error when the probe exits without a result', async () => {
    const { readiness } = service({ steps: [{ exit: 2 }] });
    const result = await readiness.get();
    assert.equal(result.status, 'error');
    assert.ok(result.message);
  });
});
