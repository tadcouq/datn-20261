import { DECK_STATUSES } from '../domain/deck-status';

/**
 * Migration v6: deck_cache was created with CHECK(status IN ('UPLOADING', …))
 * while the API returns 'UPLOADED', so caching any freshly uploaded deck rolled
 * back the whole transaction. The table is a pure cache, so rebuild it.
 */
export const DECK_CACHE_V6_SQL = `
  DROP TABLE IF EXISTS deck_cache;
  CREATE TABLE deck_cache (
    id TEXT PRIMARY KEY NOT NULL,
    course_id TEXT NOT NULL,
    week_id TEXT NOT NULL,
    title TEXT NOT NULL,
    original_filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN (${DECK_STATUSES.map((status) => `'${status}'`).join(', ')})),
    slide_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    cached_at TEXT NOT NULL,
    FOREIGN KEY(course_id) REFERENCES course_cache(id) ON DELETE CASCADE,
    FOREIGN KEY(week_id) REFERENCES course_week_cache(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS deck_cache_week_idx
    ON deck_cache(course_id, week_id, created_at DESC);
`;

export interface UserScopedDatabase {
  getAllAsync<T>(source: string, ...params: unknown[]): Promise<T[]>;
  runAsync(source: string, ...params: unknown[]): Promise<unknown>;
  withTransactionAsync(action: () => Promise<void>): Promise<void>;
}

/**
 * Deletes every row that belongs to the signed-in account (server caches and
 * pending server work). Local-first Photo v1 data is device data and is kept.
 * Returns the local file URIs of pending deck uploads so callers can delete them.
 */
export async function clearUserScopedRows(database: UserScopedDatabase): Promise<string[]> {
  let uris: string[] = [];
  await database.withTransactionAsync(async () => {
    const rows = await database.getAllAsync<{ local_uri: string }>('SELECT local_uri FROM deck_upload_jobs');
    uris = rows.map((row) => row.local_uri);
    for (const table of [
      'deck_upload_jobs',
      'deck_cache',
      'course_week_cache',
      'course_cache',
      'upload_jobs',
      'shared_copies',
      'remote_delete_jobs'
    ]) {
      await database.runAsync(`DELETE FROM ${table}`);
    }
  });
  return uris;
}

/** Data cached for one account must never be shown to, or uploaded as, another. */
export function shouldClearForSessionOwner(previousOwnerId: string | null, nextUserId: string): boolean {
  return previousOwnerId !== nextUserId;
}
