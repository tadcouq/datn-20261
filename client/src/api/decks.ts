import type { DeckStatus } from '../domain/deck-status';
import { apiRequest } from './http';

export type { DeckStatus };

export interface DeckSummary {
  id: string;
  weekId: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  status: DeckStatus;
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

export function uploadDeck(input: {
  weekId: string;
  filename: string;
  mimeType: string;
  uri: string;
  idempotencyKey: string;
}): Promise<DeckSummary> {
  const body = new FormData();
  body.append('file', {
    uri: input.uri,
    name: input.filename,
    type: input.mimeType
  } as unknown as Blob);
  return apiRequest(`/weeks/${encodeURIComponent(input.weekId)}/decks`, {
    method: 'POST',
    headers: { 'Idempotency-Key': input.idempotencyKey },
    body
  });
}

export function getDeck(deckId: string): Promise<DeckSummary> {
  return apiRequest(`/decks/${encodeURIComponent(deckId)}`);
}

/** Re-runs ingest for a FAILED deck; the same file cannot be uploaded twice to a week. */
export function retryDeck(deckId: string): Promise<DeckSummary> {
  return apiRequest(`/decks/${encodeURIComponent(deckId)}/retry`, { method: 'POST' });
}
