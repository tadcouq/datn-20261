import type { ReviewRating } from './review';

export interface SessionItem {
  kind: 'card' | 'photo';
  id: string;
  /** A second look at a card forgotten earlier in the session: not recorded, schedule unchanged. */
  practice?: boolean;
}

/** The queue after the first item is answered: a card forgotten for the first time comes back once, at the end. */
export function afterAnswer<T extends SessionItem>(queue: T[], rating: ReviewRating): T[] {
  const [current, ...rest] = queue;
  if (!current) return queue;
  return current.kind === 'card' && rating === 'forgot' && !current.practice
    ? [...rest, { ...current, id: `${current.id}:practice`, practice: true }]
    : rest;
}
