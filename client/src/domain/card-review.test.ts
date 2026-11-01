import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCardCache, reviewCard, type CachedCard } from './card-review';

const now = new Date('2026-11-01T08:00:00.000Z');

function cached(overrides: Partial<CachedCard> = {}): CachedCard {
  return {
    id: 'card-1', weekId: 'week', courseTitle: 'ML', weekTitle: 'Tuần 3', front: 'Q', back: 'A', sourceQuote: 'q',
    reviewStep: 1, nextReviewAt: '2026-11-01T00:00:00.000Z', ...overrides
  };
}

describe('reviewCard', () => {
  it('advances the step and records an event the server can replay', () => {
    const { event, schedule } = reviewCard(cached(), 'remembered', 4, 'ev-1', now, [1, 3, 7, 14]);
    assert.deepEqual(schedule, { reviewStep: 2, nextReviewAt: '2026-11-08T08:00:00.000Z' });
    assert.deepEqual(event, {
      cardId: 'card-1', deviceEventId: 'ev-1', reviewedAt: now.toISOString(), confidence: 4, grade: 'remembered',
      stepBefore: 1, stepAfter: 2, nextReviewAt: '2026-11-08T08:00:00.000Z'
    });
  });

  it('uses the custom intervals and resets on forgot', () => {
    assert.equal(reviewCard(cached({ reviewStep: 3 }), 'forgot', 1, 'ev', now, [2, 4, 8, 16]).schedule.nextReviewAt, '2026-11-03T08:00:00.000Z');
    assert.equal(reviewCard(cached(), 'forgot', 1, 'ev', now).event.stepAfter, 0);
  });
});

describe('buildCardCache', () => {
  const server = (overrides: Record<string, unknown> = {}) => ({
    id: 'card-1', weekId: 'week', front: 'Q2', back: 'A2', sourceQuote: 'q', reviewStep: 0,
    nextReviewAt: '2026-11-02T08:00:00.000Z', week: { title: 'Tuần 3', course: { title: 'ML' } }, ...overrides
  });

  it('takes text and schedule from the server', () => {
    const rows = buildCardCache([server() as any], [cached()], new Set());
    assert.equal(rows[0]!.front, 'Q2');
    assert.equal(rows[0]!.reviewStep, 0);
    assert.equal(rows[0]!.nextReviewAt, '2026-11-02T08:00:00.000Z');
  });

  it('keeps the local schedule while reviews of the card are still unsynced', () => {
    const local = cached({ reviewStep: 2, nextReviewAt: '2026-11-09T08:00:00.000Z' });
    const rows = buildCardCache([server() as any], [local], new Set(['card-1']));
    assert.equal(rows[0]!.front, 'Q2');
    assert.deepEqual([rows[0]!.reviewStep, rows[0]!.nextReviewAt], [2, '2026-11-09T08:00:00.000Z']);
  });

  it('drops cards the server no longer returns and treats a missing schedule as due now', () => {
    const rows = buildCardCache([server({ id: 'card-2', nextReviewAt: null }) as any], [cached()], new Set(), now);
    assert.deepEqual(rows.map((row) => [row.id, row.nextReviewAt]), [['card-2', now.toISOString()]]);
  });
});
