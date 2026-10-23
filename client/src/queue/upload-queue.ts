import { withServerOperation } from '../settings/server-runtime';
import * as Crypto from 'expo-crypto';
import * as ImageManipulator from 'expo-image-manipulator';
import { ApiError } from '../api/http';
import { createShare } from '../api/shares';
import { getDatabase } from '../db/database';

interface UploadJobRow {
  id: string;
  photo_id: string;
  group_id: string;
  idempotency_key: string;
  attempt_count: number;
  uri: string;
  width: number;
  height: number;
  captured_at: string;
}

export async function enqueueShare(photoId: string, groupId: string): Promise<void> {
  return withServerOperation(async () => {
    const database = await getDatabase();
    const id = Crypto.randomUUID();
    const now = new Date().toISOString();
    await database.runAsync(
      `INSERT INTO upload_jobs (
        id, photo_id, group_id, idempotency_key, status, next_attempt_at, created_at
      ) VALUES (?, ?, ?, ?, 'pending', ?, ?)`,
      id,
      photoId,
      groupId,
      Crypto.randomUUID(),
      now,
      now
    );
  });
}

export async function processUploadQueue(): Promise<{ sent: number; failed: number; blocked: number }> {
  return withServerOperation(async () => {
    const database = await getDatabase();
    const jobs = await database.getAllAsync<UploadJobRow>(
      `SELECT jobs.id, jobs.photo_id, jobs.group_id, jobs.idempotency_key,
              jobs.attempt_count, photos.uri, photos.width, photos.height, photos.captured_at
       FROM upload_jobs jobs
       JOIN photos ON photos.id = jobs.photo_id
       WHERE jobs.status IN ('pending', 'failed')
         AND jobs.next_attempt_at <= ?
         AND photos.deleted_at IS NULL
       ORDER BY jobs.created_at ASC
       LIMIT 5`,
      new Date().toISOString()
    );
    let sent = 0;
    let failed = 0;
    let blocked = 0;

    for (const job of jobs) {
      await database.runAsync("UPDATE upload_jobs SET status = 'uploading' WHERE id = ?", job.id);
      try {
        const scale = Math.min(1, 1600 / Math.max(job.width, job.height));
        const width = Math.max(1, Math.round(job.width * scale));
        const height = Math.max(1, Math.round(job.height * scale));
        const prepared = await ImageManipulator.manipulateAsync(
          job.uri,
          scale < 1 ? [{ resize: { width, height } }] : [],
          { compress: 0.84, format: ImageManipulator.SaveFormat.JPEG }
        );
        const share = await createShare({
          groupId: job.group_id,
          idempotencyKey: job.idempotency_key,
          clientMediaId: job.photo_id,
          capturedAt: job.captured_at,
          width,
          height,
          uri: prepared.uri
        });
        await database.withTransactionAsync(async () => {
          await database.runAsync(
            `INSERT INTO shared_copies(photo_id, group_id, share_id, created_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(photo_id, group_id) DO UPDATE
             SET share_id = excluded.share_id, created_at = excluded.created_at`,
            job.photo_id,
            job.group_id,
            share.id,
            new Date().toISOString()
          );
          await database.runAsync('DELETE FROM upload_jobs WHERE id = ?', job.id);
        });
        sent += 1;
      } catch (error) {
        const attempts = job.attempt_count + 1;
        const nonRetryable = error instanceof ApiError && [400, 403, 409, 413, 422].includes(error.status);
        const delaySeconds = Math.min(3600, 2 ** Math.min(attempts, 10) * 5);
        const nextAttempt = nonRetryable
          ? '9999-12-31T23:59:59.999Z'
          : new Date(Date.now() + delaySeconds * 1000).toISOString();
        await database.runAsync(
          `UPDATE upload_jobs
           SET status = 'failed', attempt_count = ?, next_attempt_at = ?, last_error = ?
           WHERE id = ?`,
          attempts,
          nextAttempt,
          error instanceof Error ? error.message.slice(0, 500) : 'Unknown upload error',
          job.id
        );
        if (nonRetryable) blocked += 1;
        else failed += 1;
      }
    }
    return { sent, failed, blocked };
  });
}
