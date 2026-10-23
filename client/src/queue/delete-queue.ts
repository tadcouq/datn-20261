import { withServerOperation } from '../settings/server-runtime';
import * as Crypto from 'expo-crypto';
import { deleteShare } from '../api/shares';
import { ApiError } from '../api/http';
import { getDatabase } from '../db/database';

interface SharedCopyRow {
  group_id: string;
  share_id: string;
}

interface DeleteJobRow extends SharedCopyRow {
  id: string;
  attempt_count: number;
}

export async function enqueueRemoteDeletesForPhoto(photoId: string): Promise<number> {
  return withServerOperation(async () => {
    const database = await getDatabase();
    const copies = await database.getAllAsync<SharedCopyRow>(
      'SELECT group_id, share_id FROM shared_copies WHERE photo_id = ?',
      photoId
    );
    const now = new Date().toISOString();
    await database.withTransactionAsync(async () => {
      for (const copy of copies) {
        await database.runAsync(
          `INSERT OR IGNORE INTO remote_delete_jobs (
            id, group_id, share_id, status, next_attempt_at, created_at
          ) VALUES (?, ?, ?, 'pending', ?, ?)`,
          Crypto.randomUUID(),
          copy.group_id,
          copy.share_id,
          now,
          now
        );
      }
  });
  return copies.length;
  });
}

export async function processRemoteDeleteQueue(): Promise<{ deleted: number; failed: number; blocked: number }> {
  return withServerOperation(async () => {
    const database = await getDatabase();
    const jobs = await database.getAllAsync<DeleteJobRow>(
      `SELECT id, group_id, share_id, attempt_count
       FROM remote_delete_jobs
       WHERE status IN ('pending', 'failed') AND next_attempt_at <= ?
       ORDER BY created_at ASC LIMIT 10`,
      new Date().toISOString()
    );
    let deleted = 0;
    let failed = 0;
    let blocked = 0;

    for (const job of jobs) {
      await database.runAsync("UPDATE remote_delete_jobs SET status = 'deleting' WHERE id = ?", job.id);
      try {
        await deleteShare(job.group_id, job.share_id);
        await database.runAsync('DELETE FROM remote_delete_jobs WHERE id = ?', job.id);
        deleted += 1;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          await database.runAsync('DELETE FROM remote_delete_jobs WHERE id = ?', job.id);
          deleted += 1;
          continue;
        }
        const attempts = job.attempt_count + 1;
        const nonRetryable = error instanceof ApiError && [400, 403, 409, 422].includes(error.status);
        const delaySeconds = Math.min(3600, 2 ** Math.min(attempts, 10) * 5);
        await database.runAsync(
          `UPDATE remote_delete_jobs
           SET status = 'failed', attempt_count = ?, next_attempt_at = ?, last_error = ?
           WHERE id = ?`,
          attempts,
          nonRetryable ? '9999-12-31T23:59:59.999Z' : new Date(Date.now() + delaySeconds * 1000).toISOString(),
          error instanceof Error ? error.message.slice(0, 500) : 'Unknown delete error',
          job.id
        );
        nonRetryable ? blocked += 1 : failed += 1;
      }
    }
    return { deleted, failed, blocked };
  });
}

export async function clearGroupSyncState(groupId: string): Promise<void> {
  const database = await getDatabase();
  await database.withTransactionAsync(async () => {
    await database.runAsync('DELETE FROM upload_jobs WHERE group_id = ?', groupId);
    await database.runAsync('DELETE FROM shared_copies WHERE group_id = ?', groupId);
    await database.runAsync('DELETE FROM remote_delete_jobs WHERE group_id = ?', groupId);
  });
}

export async function clearAllServerSyncState(): Promise<void> {
  const database = await getDatabase();
  await database.withTransactionAsync(async () => {
    await database.runAsync('DELETE FROM upload_jobs');
    await database.runAsync('DELETE FROM shared_copies');
    await database.runAsync('DELETE FROM remote_delete_jobs');
  });
}
