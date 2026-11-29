import type { StudyCard } from '../api/cards';
import { REVIEW_INTERVAL_DAYS, type ReviewRating } from './review';
import { addReviewDays } from './time';

/** Steps 0–3 use the learner's four intervals; later steps double them up to MAX_INTERVAL_DAYS (Đợt 15). */
export const MAX_CARD_STEP = 10;
const MAX_INTERVAL_DAYS = 365;
const CONFIDENT = 4;
const CONFIDENT_MISS_MS = 12 * 3_600_000;

/** Days until the next review at `step`. */
export function cardInterval(step: number, intervals: readonly number[]): number {
  const last = intervals.length - 1;
  return step <= last ? intervals[step]! : Math.min(MAX_INTERVAL_DAYS, intervals[last]! * 2 ** (step - last));
}

/**
 * Card schedule: remembered moves one step on (past the fixed intervals, doubling); blurred repeats after the
 * first interval, one step down when the learner was confident; forgot restarts, and comes back in 12 hours
 * instead of a day when the learner was confident (a confident miss is the one most worth catching early).
 */
function nextCardReview(step: number, rating: ReviewRating, confidence: number, now: Date, intervals: readonly number[]) {
  if (rating === 'forgot') {
    const due = confidence >= CONFIDENT ? new Date(now.getTime() + CONFIDENT_MISS_MS) : addReviewDays(now, intervals[0]!);
    return { step: 0, nextReviewAt: due.toISOString() };
  }
  if (rating === 'blurred') {
    const kept = Math.min(step, MAX_CARD_STEP);
    return { step: confidence >= CONFIDENT ? Math.max(0, kept - 1) : kept, nextReviewAt: addReviewDays(now, intervals[0]!).toISOString() };
  }
  const next = Math.min(step + 1, MAX_CARD_STEP);
  return { step: next, nextReviewAt: addReviewDays(now, cardInterval(next, intervals)).toISOString() };
}

/** An ACCEPTED card kept on the device so it can be reviewed offline. */
export interface CachedCard {
  id: string;
  weekId: string;
  /** Source slide, when the card came from one; opened from the review screen. */
  slideId: string | null;
  /** '' for rows cached before v14 until the next refresh. */
  courseId: string;
  /** YYYY-MM-DD, set by the learner on the course (Đợt 15). */
  courseExamDate: string | null;
  courseTitle: string;
  weekTitle: string;
  front: string;
  back: string;
  sourceQuote: string;
  reviewStep: number;
  nextReviewAt: string;
}

/** Same shape as ReviewEvent in contracts/openapi.yaml. */
export interface CardReviewEvent {
  cardId: string;
  deviceEventId: string;
  reviewedAt: string;
  confidence: number;
  grade: ReviewRating;
  stepBefore: number;
  stepAfter: number;
  nextReviewAt: string;
}

export function reviewCard(
  card: Pick<CachedCard, 'id' | 'reviewStep'>,
  rating: ReviewRating,
  confidence: number,
  deviceEventId: string,
  now = new Date(),
  intervals: readonly number[] = REVIEW_INTERVAL_DAYS
): { event: CardReviewEvent; schedule: { reviewStep: number; nextReviewAt: string } } {
  const result = nextCardReview(card.reviewStep, rating, confidence, now, intervals);
  return {
    event: {
      cardId: card.id,
      deviceEventId,
      reviewedAt: now.toISOString(),
      confidence,
      grade: rating,
      stepBefore: card.reviewStep,
      stepAfter: result.step,
      nextReviewAt: result.nextReviewAt
    },
    schedule: { reviewStep: result.step, nextReviewAt: result.nextReviewAt }
  };
}

type ServerCard = Pick<StudyCard, 'id' | 'weekId' | 'slideId' | 'front' | 'back' | 'sourceQuote' | 'reviewStep' | 'nextReviewAt'> & {
  week: { title: string; course: { id: string; title: string; examDate?: string | null } };
};

/**
 * The server list replaces the cache (edits, deletions, reviews from another device), except
 * the schedule of cards whose reviews are still in the outbox: those are newer than the server.
 */
export function buildCardCache(
  serverCards: ServerCard[],
  local: CachedCard[],
  unsyncedCardIds: ReadonlySet<string>,
  now = new Date()
): CachedCard[] {
  const byId = new Map(local.map((card) => [card.id, card]));
  return serverCards.map((card) => {
    const mine = unsyncedCardIds.has(card.id) ? byId.get(card.id) : undefined;
    return {
      id: card.id,
      weekId: card.weekId,
      slideId: card.slideId ?? null,
      courseId: card.week.course.id,
      courseExamDate: card.week.course.examDate ?? null,
      courseTitle: card.week.course.title,
      weekTitle: card.week.title,
      front: card.front,
      back: card.back,
      sourceQuote: card.sourceQuote,
      reviewStep: mine?.reviewStep ?? card.reviewStep,
      nextReviewAt: mine?.nextReviewAt ?? card.nextReviewAt ?? now.toISOString()
    };
  });
}

/** Every page of a cursor-paged list: asks again with the last id while pages come back full. */
export async function collectPages<T extends { id: string }>(
  fetchPage: (cursor: string | undefined) => Promise<T[]>,
  pageSize: number
): Promise<T[]> {
  const all: T[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await fetchPage(cursor);
    all.push(...page);
    if (page.length < pageSize) return all;
    cursor = page[page.length - 1]!.id;
  }
}
