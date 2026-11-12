import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hash } from 'bcryptjs';
import { DomainException } from '../common/domain.exception';
import { AuthService } from './auth.service';

const userId = '20c498ea-eb26-4496-b72b-38c8783da92a';

async function harness(storageOverrides: Record<string, unknown> = {}) {
  const passwordHash = await hash('correct horse', 4);
  const deletedPrefixes: string[] = [];
  const deletedKeys: string[] = [];
  let userDeleted = false;
  const prisma = {
    user: {
      findUnique: async () => ({ id: userId, deletedAt: null, passwordHash }),
      delete: async () => { userDeleted = true; return {}; }
    }
  };
  const storage = {
    delete: async (key: string) => { deletedKeys.push(key); },
    deletePrefix: async (prefix: string) => { deletedPrefixes.push(prefix); return 0; },
    ...storageOverrides
  };
  const service = new AuthService(prisma as any, {} as any, {} as any, storage as any);
  return { service, deletedPrefixes, deletedKeys, isUserDeleted: () => userDeleted };
}

describe('AuthService.deleteAccount', () => {
  it('removes every Deck and Slide object under the user prefix', async () => {
    const { service, deletedPrefixes, deletedKeys, isUserDeleted } = await harness();

    await service.deleteAccount(userId, 'correct horse');

    // Only the owner's prefix: nothing outside `users/<id>/` belongs to the account any more.
    assert.deepEqual(deletedPrefixes, [`users/${userId}/`]);
    assert.deepEqual(deletedKeys, []);
    assert.equal(isUserDeleted(), true);
  });

  it('keeps the account when object storage cleanup fails so the user can retry', async () => {
    const { service, isUserDeleted } = await harness({
      deletePrefix: async () => { throw new Error('MinIO down'); }
    });

    await assert.rejects(
      service.deleteAccount(userId, 'correct horse'),
      (error: unknown) => error instanceof DomainException
        && (error.getResponse() as { code: string }).code === 'ACCOUNT_DELETE_STORAGE_UNAVAILABLE'
    );
    assert.equal(isUserDeleted(), false);
  });
});
