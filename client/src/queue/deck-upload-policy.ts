/**
 * retryable: network/5xx/rate limit, retried with backoff.
 * auth: 401 (session expired or signed out); retried with backoff and resumed
 *       immediately after the next sign-in instead of being parked forever.
 * blocked: the request itself is wrong; only a manual retry helps.
 */
export type DeckUploadErrorDisposition = 'retryable' | 'auth' | 'blocked';

interface StatusError {
  status: number;
}

function hasStatus(error: unknown): error is StatusError {
  return typeof error === 'object' && error !== null &&
    typeof (error as { status?: unknown }).status === 'number';
}

export function classifyDeckUploadError(error: unknown): DeckUploadErrorDisposition {
  if (!hasStatus(error)) return 'retryable';
  if (error.status === 401) return 'auth';
  return [400, 403, 404, 409, 413, 415, 422].includes(error.status)
    ? 'blocked'
    : 'retryable';
}

export function deckUploadRetryAt(completedAttempts: number, nowMs = Date.now()): string {
  const safeAttempts = Math.max(1, Math.floor(completedAttempts));
  const delaySeconds = Math.min(3600, 5 * 2 ** Math.min(safeAttempts, 10));
  return new Date(nowMs + delaySeconds * 1000).toISOString();
}

interface SqlRunner {
  runAsync(sql: string, ...params: string[]): Promise<unknown>;
}

/**
 * After a sign-in, jobs that failed while the session was gone (401) should not
 * wait out their backoff. Blocked jobs stay blocked: they need the user.
 */
export async function resumeFailedQueueJobs(database: SqlRunner, nowIso = new Date().toISOString()): Promise<void> {
  await database.runAsync(
    "UPDATE deck_upload_jobs SET next_attempt_at = ?, updated_at = ? WHERE status = 'failed'",
    nowIso, nowIso
  );
  await database.runAsync(
    "UPDATE capture_jobs SET next_attempt_at = ?, updated_at = ? WHERE sync_status = 'failed' OR confirm_pending = 1",
    nowIso, nowIso
  );
}
