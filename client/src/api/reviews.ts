import type { CardReviewEvent } from '../domain/card-review';
import { apiRequest } from './http';
import type { StudyCard } from './cards';

export interface SyncReviewsResult {
  accepted: number;
  duplicates: number;
  /** Events for cards that were deleted, are not ACCEPTED or belong to someone else. */
  skipped: number;
  cards: Array<{ id: string; reviewStep: number; nextReviewAt: string }>;
}

export function listDueCards(limit = 10): Promise<StudyCard[]> {
  return apiRequest(`/cards/due?limit=${limit}`);
}

export function syncReviews(events: CardReviewEvent[]): Promise<SyncReviewsResult> {
  return apiRequest('/reviews/sync', { method: 'POST', body: JSON.stringify({ events }) });
}
