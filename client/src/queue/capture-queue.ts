import * as Crypto from 'expo-crypto';
import type { CourseMode } from '../api/courses';
import { getDatabase } from '../db/database';
import { initialMatchStatus } from '../features/capture/capture-target';
import { confirmCapture, createCapture, type CaptureDetail } from '../api/captures';
import {
  optimisticConfirmation,
  parseCachedCandidates,
  type CaptureMatchStatus,
  type MatchCandidate,
  type OcrSource
} from '../domain/capture-match';
import { withServerOperation } from '../settings/server-runtime';
import { persistSlideCapture, removeSlideCapture } from '../platform/slide-capture-storage';
import { singleFlight } from './single-flight';
import { classifyDeckUploadError, deckUploadRetryAt } from './deck-upload-policy';

/** Settings that remember the Course/Week of the latest slide capture. */
export const LAST_CAPTURE_COURSE_KEY = 'lastCaptureCourseId';
export const LAST_CAPTURE_WEEK_KEY = 'lastCaptureWeekId';

export interface CaptureInput {
  /** Mode of the course; a PHOTO_NOTES capture is final (NONE) from the start. */
  mode: CourseMode;
  courseId: string;
  weekId: string;
  uri: string;
  ocrText: string;
  ocrSource: OcrSource;
  ocrConfidence: number | null;
  note?: string | null;
  takenAt: string;
}

export interface LocalCapture {
  id: string;
  courseId: string;
  weekId: string;
  uri: string;
  ocrText: string;
  ocrSource: OcrSource;
  note: string | null;
  takenAt: string;
  serverCaptureId: string | null;
  syncStatus: 'pending' | 'uploading' | 'failed' | 'blocked' | 'synced';
  matchStatus: CaptureMatchStatus | null;
  slideId: string | null;
  lastError: string | null;
  /** The user's slide decision is stored locally and not yet accepted by the server. */
  confirmPending: boolean;
  /** Last server suggestions, so a slide can be picked offline. */
  candidates: MatchCandidate[];
}

interface CaptureJobRow {
  id: string;
  course_id: string;
  week_id: string;
  local_uri: string;
  ocr_text: string;
  ocr_source: OcrSource;
  ocr_confidence: number | null;
  note: string | null;
  taken_at: string;
  idempotency_key: string;
  server_capture_id: string | null;
  sync_status: LocalCapture['syncStatus'];
  match_status: CaptureMatchStatus | null;
  slide_id: string | null;
  attempt_count: number;
  last_error: string | null;
  confirm_pending: number;
  confirm_slide_id: string | null;
  candidates_json: string | null;
}

const mapCapture = (row: CaptureJobRow): LocalCapture => ({
  id: row.id,
  courseId: row.course_id,
  weekId: row.week_id,
  uri: row.local_uri,
  ocrText: row.ocr_text,
  ocrSource: row.ocr_source,
  note: row.note,
  takenAt: row.taken_at,
  serverCaptureId: row.server_capture_id,
  syncStatus: row.sync_status,
  matchStatus: row.match_status,
  slideId: row.slide_id,
  lastError: row.last_error,
  confirmPending: row.confirm_pending === 1,
  candidates: parseCachedCandidates(row.candidates_json)
});

/** Keeps the photo on the device and queues the OCR text for the server. */
export async function enqueueCapture(input: CaptureInput): Promise<string> {
  const database = await getDatabase();
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();
  const localUri = await persistSlideCapture(input.uri, id);
  await database.runAsync(
    `INSERT INTO capture_jobs(
      id, course_id, week_id, local_uri, ocr_text, ocr_source, ocr_confidence, note,
      taken_at, idempotency_key, sync_status, match_status, next_attempt_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
    id, input.courseId, input.weekId, localUri, input.ocrText, input.ocrSource,
    input.ocrConfidence, input.note?.trim() || null, input.takenAt, Crypto.randomUUID(),
    initialMatchStatus(input.mode), now, now, now
  ).catch(async (error: unknown) => {
    await removeSlideCapture(localUri).catch(() => undefined);
    throw error;
  });
  return id;
}

export async function getLocalCapture(id: string): Promise<LocalCapture | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<CaptureJobRow>('SELECT * FROM capture_jobs WHERE id = ?', id);
  return row ? mapCapture(row) : null;
}

export async function listLocalCaptures(courseId: string, weekId: string): Promise<LocalCapture[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<CaptureJobRow>(
    'SELECT * FROM capture_jobs WHERE course_id = ? AND week_id = ? ORDER BY taken_at DESC',
    courseId, weekId
  );
  return rows.map(mapCapture);
}

export async function retryCaptureSync(id: string): Promise<void> {
  const database = await getDatabase();
  const now = new Date().toISOString();
  await database.runAsync(
    `UPDATE capture_jobs
     SET sync_status = 'pending', next_attempt_at = ?, last_error = NULL, updated_at = ?
     WHERE id = ? AND sync_status IN ('failed', 'blocked')`,
    now, now, id
  );
}

/**
 * Stores the server's latest match status and suggestions (detail screen refresh,
 * rematch after deck READY). A pending local decision wins over server state.
 */
export async function recordServerCapture(
  id: string,
  detail: { matchStatus: CaptureMatchStatus; slideId: string | null; match?: { candidates: MatchCandidate[] } }
): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `UPDATE capture_jobs SET
       match_status = CASE WHEN confirm_pending = 1 THEN match_status ELSE ? END,
       slide_id = CASE WHEN confirm_pending = 1 THEN slide_id ELSE ? END,
       candidates_json = COALESCE(?, candidates_json),
       updated_at = ?
     WHERE id = ?`,
    detail.matchStatus, detail.slideId,
    detail.match ? JSON.stringify(detail.match.candidates) : null,
    new Date().toISOString(), id
  );
}

/**
 * slideId null records "Không thuộc slide". The decision is saved locally first
 * and sent right away when the capture is synced; offline (or before sync) it
 * stays queued and the capture queue sends it later. Only a request the server
 * rejects (e.g. the capture already has accepted cards) is undone and rethrown.
 */
export async function confirmLocalCapture(capture: LocalCapture, slideId: string | null): Promise<'confirmed' | 'queued'> {
  const database = await getDatabase();
  const local = optimisticConfirmation(slideId);
  await database.runAsync(
    `UPDATE capture_jobs SET
       confirm_pending = 1, confirm_slide_id = ?, match_status = ?, slide_id = ?, updated_at = ?
     WHERE id = ?`,
    slideId, local.matchStatus, local.slideId, new Date().toISOString(), capture.id
  );
  if (!capture.serverCaptureId) return 'queued';
  try {
    await sendConfirmation(capture.id, capture.serverCaptureId, slideId);
    return 'confirmed';
  } catch (error) {
    if (classifyDeckUploadError(error) !== 'blocked') return 'queued';
    await database.runAsync(
      `UPDATE capture_jobs SET
         confirm_pending = 0, confirm_slide_id = NULL, match_status = ?, slide_id = ?, updated_at = ?
       WHERE id = ?`,
      capture.matchStatus, capture.slideId, new Date().toISOString(), capture.id
    );
    throw error;
  }
}

async function sendConfirmation(id: string, serverCaptureId: string, slideId: string | null): Promise<void> {
  const confirmed = await confirmCapture(serverCaptureId, slideId);
  const database = await getDatabase();
  // Only clear the outbox if the user did not pick something else meanwhile.
  await database.runAsync(
    `UPDATE capture_jobs SET
       confirm_pending = 0, confirm_slide_id = NULL, match_status = ?, slide_id = ?,
       last_error = NULL, updated_at = ?
     WHERE id = ? AND confirm_pending = 1 AND confirm_slide_id IS ?`,
    confirmed.matchStatus, confirmed.slideId, new Date().toISOString(), id, slideId
  );
}

/** Deferred confirm from the queue; transient failures back off, a rejection drops the decision. */
async function flushConfirmation(job: CaptureJobRow, serverCaptureId: string): Promise<void> {
  try {
    await sendConfirmation(job.id, serverCaptureId, job.confirm_slide_id);
  } catch (error) {
    const blockedJob = classifyDeckUploadError(error) === 'blocked';
    const attemptCount = job.attempt_count + 1;
    const now = new Date().toISOString();
    const database = await getDatabase();
    await database.runAsync(
      `UPDATE capture_jobs SET
         confirm_pending = ?, attempt_count = ?, next_attempt_at = ?, last_error = ?, updated_at = ?
       WHERE id = ?`,
      blockedJob ? 0 : 1,
      attemptCount,
      blockedJob ? now : deckUploadRetryAt(attemptCount),
      error instanceof Error ? error.message.slice(0, 500) : 'Unknown confirm error',
      now,
      job.id
    );
  }
}

type CaptureRunResult = { synced: CaptureDetail[]; failed: number; blocked: number };

const captureFlight = singleFlight(() => withServerOperation(syncReadyCaptures));

export function processCaptureQueue(): Promise<CaptureRunResult> {
  return captureFlight.run();
}

export function waitForCaptureQueueIdle(): Promise<void> {
  return captureFlight.idle();
}

async function syncReadyCaptures(): Promise<CaptureRunResult> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<CaptureJobRow>(
    `SELECT * FROM capture_jobs
     WHERE (sync_status IN ('pending', 'failed', 'uploading')
            OR (sync_status = 'synced' AND confirm_pending = 1))
       AND next_attempt_at <= ?
     ORDER BY created_at ASC LIMIT 10`,
    new Date().toISOString()
  );
  const synced: CaptureDetail[] = [];
  let failed = 0;
  let blocked = 0;
  for (const job of rows) {
    if (job.sync_status === 'synced') {
      if (job.server_capture_id) await flushConfirmation(job, job.server_capture_id);
      continue;
    }
    await database.runAsync(
      "UPDATE capture_jobs SET sync_status = 'uploading', updated_at = ? WHERE id = ?",
      new Date().toISOString(), job.id
    );
    try {
      // The idempotency key makes a retry after a lost response return the same capture.
      const capture = await createCapture({
        weekId: job.week_id,
        takenAt: job.taken_at,
        ocrText: job.ocr_text,
        ocrSource: job.ocr_source,
        ocrConfidence: job.ocr_confidence,
        note: job.note,
        idempotencyKey: job.idempotency_key
      });
      synced.push(capture);
      // A decision made before sync keeps its optimistic status until it is sent below.
      await database.runAsync(
        `UPDATE capture_jobs SET
           sync_status = 'synced', server_capture_id = ?,
           match_status = CASE WHEN confirm_pending = 1 THEN match_status ELSE ? END,
           slide_id = CASE WHEN confirm_pending = 1 THEN slide_id ELSE ? END,
           candidates_json = ?, attempt_count = 0, last_error = NULL, updated_at = ?
         WHERE id = ?`,
        capture.id, capture.matchStatus, capture.slideId, JSON.stringify(capture.match?.candidates ?? []),
        new Date().toISOString(), job.id
      );
      // Re-read: the user may have confirmed while the create request was in flight.
      const latest = await database.getFirstAsync<CaptureJobRow>('SELECT * FROM capture_jobs WHERE id = ?', job.id);
      if (latest?.confirm_pending === 1) await flushConfirmation(latest, capture.id);
    } catch (error) {
      const attemptCount = job.attempt_count + 1;
      const blockedJob = classifyDeckUploadError(error) === 'blocked';
      await database.runAsync(
        `UPDATE capture_jobs SET
           sync_status = ?, attempt_count = ?, next_attempt_at = ?, last_error = ?, updated_at = ?
         WHERE id = ?`,
        blockedJob ? 'blocked' : 'failed',
        attemptCount,
        blockedJob ? '9999-12-31T23:59:59.999Z' : deckUploadRetryAt(attemptCount),
        error instanceof Error ? error.message.slice(0, 500) : 'Unknown sync error',
        new Date().toISOString(),
        job.id
      );
      blockedJob ? blocked++ : failed++;
    }
  }
  return { synced, failed, blocked };
}
