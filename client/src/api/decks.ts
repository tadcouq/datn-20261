import type { DeckStatus } from '../domain/deck-status';
import { filePart } from '../platform/upload-file';
import { apiRequest } from './http';

export type { DeckStatus };
export type DeckKind = 'LECTURE' | 'EXERCISE';

export interface DeckSummary {
  id: string;
  weekId: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  status: DeckStatus;
  /** Absent on decks read back from the offline cache (deck_cache has no column for it). */
  kind?: DeckKind;
  pageCount: number | null;
  slideCount?: number;
  error: { code: string; message: string | null } | null;
  jobId: string | null;
  createdAt: string;
  updatedAt: string;
}

export function listDecks(weekId: string): Promise<DeckSummary[]> {
  return apiRequest(`/weeks/${encodeURIComponent(weekId)}/decks`);
}

export async function uploadDeck(input: {
  weekId: string;
  filename: string;
  mimeType: string;
  uri: string;
  idempotencyKey: string;
}): Promise<DeckSummary> {
  const body = new FormData();
  body.append('file', await filePart(input.uri, input.filename, input.mimeType));
  return apiRequest(`/weeks/${encodeURIComponent(input.weekId)}/decks`, {
    method: 'POST',
    headers: { 'Idempotency-Key': input.idempotencyKey },
    body
  });
}

export function getDeck(deckId: string): Promise<DeckSummary> {
  return apiRequest(`/decks/${encodeURIComponent(deckId)}`);
}

/** Lecture slides or an exercise sheet; only a label. */
export function updateDeckKind(deckId: string, kind: DeckKind): Promise<DeckSummary> {
  return apiRequest(`/decks/${encodeURIComponent(deckId)}`, { method: 'PATCH', body: JSON.stringify({ kind }) });
}

/** Deletes a READY or FAILED deck with its slides; captures linked to them go back to "chưa gắn slide". */
export function deleteDeck(deckId: string): Promise<{ deleted: true }> {
  return apiRequest(`/decks/${encodeURIComponent(deckId)}`, { method: 'DELETE' });
}

/** Re-runs ingest for a FAILED deck; the same file cannot be uploaded twice to a week. */
export function retryDeck(deckId: string): Promise<DeckSummary> {
  return apiRequest(`/decks/${encodeURIComponent(deckId)}/retry`, { method: 'POST' });
}
