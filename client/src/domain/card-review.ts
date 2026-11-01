import type { StudyCard } from '../api/cards';
import { nextReview, REVIEW_INTERVAL_DAYS, type ReviewRating } from './review';

/** An ACCEPTED card kept on the device so it can be reviewed offline. */
export interface CachedCard {
  id: string;
  weekId: string;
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
  const result = nextReview(card.reviewStep, rating, now, intervals);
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

type ServerCard = Pick<StudyCard, 'id' | 'weekId' | 'front' | 'back' | 'sourceQuote' | 'reviewStep' | 'nextReviewAt'> & {
  week: { title: string; course: { title: string } };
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
