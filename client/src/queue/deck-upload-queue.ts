import * as Crypto from 'expo-crypto';
import { getDatabase } from '../db/database';
import { uploadDeck, type DeckSummary } from '../api/decks';
import { withServerOperation } from '../settings/server-runtime';
import { classifyDeckUploadError, deckUploadRetryAt } from './deck-upload-policy';

export const DECK_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'
] as const;

export interface DeckUploadInput {
  courseId: string;
  weekId: string;
  title: string;
  uri: string;
  filename: string;
  mimeType: string;
  fileSize?: number | null;
}

export interface DeckUploadJob {
  id: string;
  courseId: string;
  weekId: string;
  title: string;
  uri: string;
  filename: string;
  mimeType: string;
  fileSize: number | null;
  status: 'pending' | 'uploading' | 'failed' | 'blocked';
  attemptCount: number;
  nextAttemptAt: string;
  lastError: string | null;
  createdAt: string;
}

interface DeckUploadJobRow {
  id: string;
  course_id: string;
  week_id: string;
  title: string;
  local_uri: string;
  filename: string;
  mime_type: string;
  file_size: number | null;
  idempotency_key: string;
  status: DeckUploadJob['status'];
  attempt_count: number;
  next_attempt_at: string;
  last_error: string | null;
  created_at: string;
}

const mapJob = (row: DeckUploadJobRow): DeckUploadJob => ({
  id: row.id,
  courseId: row.course_id,
  weekId: row.week_id,
  title: row.title,
  uri: row.local_uri,
  filename: row.filename,
  mimeType: row.mime_type,
  fileSize: row.file_size,
  status: row.status,
  attemptCount: row.attempt_count,
  nextAttemptAt: row.next_attempt_at,
  lastError: row.last_error,
  createdAt: row.created_at
});

export async function enqueueDeckUpload(input: DeckUploadInput): Promise<string> {
  if (!DECK_MIME_TYPES.includes(input.mimeType as typeof DECK_MIME_TYPES[number])) {
    throw new Error('Chỉ hỗ trợ tệp PDF hoặc PowerPoint.');
  }
  const database = await getDatabase();
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();
  await database.runAsync(
    `INSERT INTO deck_upload_jobs(
      id, course_id, week_id, title, local_uri, filename, mime_type, file_size,
      idempotency_key, status, next_attempt_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
    id, input.courseId, input.weekId, input.title.trim() || input.filename,
    input.uri, input.filename, input.mimeType, input.fileSize ?? null,
    Crypto.randomUUID(), now, now, now
  );
  return id;
}

export async function listDeckUploadJobs(courseId: string, weekId: string): Promise<DeckUploadJob[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<DeckUploadJobRow>(
    `SELECT * FROM deck_upload_jobs
     WHERE course_id = ? AND week_id = ?
     ORDER BY created_at DESC`,
    courseId, weekId
  );
  return rows.map(mapJob);
}

export async function retryDeckUpload(jobId: string): Promise<void> {
  const database = await getDatabase();
  const now = new Date().toISOString();
  await database.runAsync(
    `UPDATE deck_upload_jobs
     SET status = 'pending', next_attempt_at = ?, last_error = NULL, updated_at = ?
     WHERE id = ?`,
    now, now, jobId
  );
}

export async function processDeckUploadQueue(): Promise<{ uploaded: DeckSummary[]; failed: number; blocked: number }> {
  return withServerOperation(async () => {
  const database = await getDatabase();
  const rows = await database.getAllAsync<DeckUploadJobRow>(
    `SELECT * FROM deck_upload_jobs
     WHERE status IN ('pending', 'failed', 'uploading') AND next_attempt_at <= ?
     ORDER BY created_at ASC LIMIT 3`,
    new Date().toISOString()
  );
  const uploaded: DeckSummary[] = [];
  let failed = 0;
  let blocked = 0;
  for (const job of rows) {
    await database.runAsync(
      "UPDATE deck_upload_jobs SET status = 'uploading', updated_at = ? WHERE id = ?",
      new Date().toISOString(), job.id
    );
    try {
      const deck = await uploadDeck({
        weekId: job.week_id,
        filename: job.filename,
        mimeType: job.mime_type,
        uri: job.local_uri,
        idempotencyKey: job.idempotency_key
      });
      uploaded.push(deck);
      await database.runAsync('DELETE FROM deck_upload_jobs WHERE id = ?', job.id);
    } catch (error) {
      const attemptCount = job.attempt_count + 1;
      const disposition = classifyDeckUploadError(error);
      const blockedJob = disposition === 'blocked';
      await database.runAsync(
        `UPDATE deck_upload_jobs SET
           status = ?, attempt_count = ?, next_attempt_at = ?, last_error = ?, updated_at = ?
         WHERE id = ?`,
        blockedJob ? 'blocked' : 'failed',
        attemptCount,
        blockedJob ? '9999-12-31T23:59:59.999Z' : deckUploadRetryAt(attemptCount),
        error instanceof Error ? error.message.slice(0, 500) : 'Unknown upload error',
        new Date().toISOString(),
        job.id
      );
      blockedJob ? blocked++ : failed++;
    }
  }
  return { uploaded, failed, blocked };
  });
}
