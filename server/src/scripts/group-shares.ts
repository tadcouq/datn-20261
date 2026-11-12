import type { StorageService } from '../storage/storage.service';

/** Prefix of the removed photo Shares (Group v1). Deck files live under `users/<id>/`. */
export const GROUP_SHARES_PREFIX = 'groups/';

/**
 * One-off cleanup after upgrading past the Groups/Shares removal. Does not read the
 * database, so it can run before or after the migration and is safe to re-run.
 */
export async function cleanupGroupShares(storage: Pick<StorageService, 'deletePrefix'>): Promise<number> {
  return storage.deletePrefix(GROUP_SHARES_PREFIX);
}
