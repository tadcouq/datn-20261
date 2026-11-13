import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TutorRuntimeRegistry } from './registry';
import type { TutorRuntime } from './types';

const runtime = (id: string, enabled = true) => ({ id, label: id, enabled: () => enabled }) as unknown as TutorRuntime;
const registry = (stored: string | null, runtimes: TutorRuntime[]) =>
  new TutorRuntimeRegistry(runtimes, { serverSetting: { findUnique: async () => (stored === null ? null : { tutorRuntime: stored }) } } as any);

describe('TutorRuntimeRegistry', () => {
  const claude = runtime('CLAUDE_CLI');
  const codex = runtime('CODEX_CLI');

  it('looks runtimes up by id', () => {
    const r = registry(null, [claude, codex]);
    assert.equal(r.get('CODEX_CLI'), codex);
    assert.equal(r.get('NOPE'), undefined);
    assert.deepEqual(r.all(), [claude, codex]);
  });

  it('active() reads ServerSetting.tutorRuntime', async () => {
    assert.equal(await registry('CODEX_CLI', [claude, codex]).active(), codex);
  });

  it('falls back to Claude when nothing is stored, the id is unknown or the runtime is disabled', async () => {
    assert.equal(await registry(null, [claude, codex]).active(), claude);
    assert.equal(await registry('GONE', [claude, codex]).active(), claude);
    assert.equal(await registry('CODEX_CLI', [claude, runtime('CODEX_CLI', false)]).active(), claude);
  });
});
