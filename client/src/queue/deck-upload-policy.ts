export type DeckUploadErrorDisposition = 'retryable' | 'blocked';

interface StatusError {
  status: number;
}

function hasStatus(error: unknown): error is StatusError {
  return typeof error === 'object' && error !== null &&
    typeof (error as { status?: unknown }).status === 'number';
}

export function classifyDeckUploadError(error: unknown): DeckUploadErrorDisposition {
  if (!hasStatus(error)) return 'retryable';
  return [400, 401, 403, 404, 409, 413, 415, 422].includes(error.status)
    ? 'blocked'
    : 'retryable';
}

export function deckUploadRetryAt(completedAttempts: number, nowMs = Date.now()): string {
  const safeAttempts = Math.max(1, Math.floor(completedAttempts));
  const delaySeconds = Math.min(3600, 5 * 2 ** Math.min(safeAttempts, 10));
  return new Date(nowMs + delaySeconds * 1000).toISOString();
}
