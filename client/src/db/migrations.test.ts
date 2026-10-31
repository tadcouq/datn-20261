import assert from 'node:assert/strict';
import { it } from 'node:test';
import { pendingMigrationVersions } from './migrations';

it('applies every unapplied migration in ascending order', () => {
  assert.deepEqual(pendingMigrationVersions([1, 2, 3, 4], [1, 2, 3, 4, 5, 6]), [5, 6]);
  assert.deepEqual(pendingMigrationVersions([], [2, 1]), [1, 2]);
});

it('does not reapply recorded versions and rejects duplicate migration definitions', () => {
  assert.deepEqual(pendingMigrationVersions([1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6]), []);
  assert.throws(() => pendingMigrationVersions([], [1, 1]), /duplicate migration version/i);
});
