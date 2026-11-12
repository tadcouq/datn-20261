import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cleanupGroupShares, GROUP_SHARES_PREFIX } from './group-shares';

describe('cleanupGroupShares', () => {
  it('deletes only the old share prefix and reports the count', async () => {
    const prefixes: string[] = [];
    const removed = await cleanupGroupShares({
      deletePrefix: async (prefix: string) => { prefixes.push(prefix); return 7; }
    });

    assert.equal(GROUP_SHARES_PREFIX, 'groups/');
    assert.deepEqual(prefixes, ['groups/']);
    assert.equal(removed, 7);
  });

  it('reports zero on a re-run when nothing is left', async () => {
    assert.equal(await cleanupGroupShares({ deletePrefix: async () => 0 }), 0);
  });
});
