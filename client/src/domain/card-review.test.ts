import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCardCache, cardInterval, collectPages, reviewCard, type CachedCard } from './card-review';

const now = new Date('2026-11-01T08:00:00.000Z');

function cached(overrides: Partial<CachedCard> = {}): CachedCard {
  return {
    id: 'card-1', weekId: 'week', slideId: null, courseId: 'course', courseExamDate: null, courseTitle: 'ML', weekTitle: 'Tuần 3', front: 'Q', back: 'A', sourceQuote: 'q',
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
    id: 'card-1', weekId: 'week', slideId: 'slide-1', front: 'Q2', back: 'A2', sourceQuote: 'q', reviewStep: 0,
    nextReviewAt: '2026-11-02T08:00:00.000Z', week: { title: 'Tuần 3', course: { id: 'course', title: 'ML', examDate: '2026-12-20' } }, ...overrides
  });

  it('takes text and schedule from the server', () => {
    const rows = buildCardCache([server() as any], [cached()], new Set());
    assert.equal(rows[0]!.front, 'Q2');
    assert.equal(rows[0]!.slideId, 'slide-1');
    assert.deepEqual([rows[0]!.courseId, rows[0]!.courseExamDate], ['course', '2026-12-20']);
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

describe('collectPages', () => {
  const ids = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ id: `c${from + i}` }));

  it('asks for the next page with the last id until a page is short', async () => {
    const cursors: (string | undefined)[] = [];
    const pages = [ids(3), ids(3, 3), ids(1, 6)];
    const all = await collectPages(async (cursor) => { cursors.push(cursor); return pages.shift()!; }, 3);
    assert.equal(all.length, 7);
    assert.deepEqual(cursors, [undefined, 'c2', 'c5']);
  });

  it('stops after one call when the first page is short, and lets a failure through', async () => {
    let calls = 0;
    assert.deepEqual(await collectPages(async () => { calls++; return []; }, 3), []);
    assert.equal(calls, 1);
    await assert.rejects(collectPages(async (cursor) => { if (cursor) throw new Error('offline'); return ids(3); }, 3), /offline/);
  });
});

describe('stretching the schedule (Đợt 15)', () => {
  const at = (days: number, hours = 0) => new Date(now.getTime() + (days * 24 + hours) * 3_600_000).toISOString();

  it('keeps the four fixed intervals, then doubles up to 365 days', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 8, 10].map((step) => cardInterval(step, [1, 3, 7, 14])), [1, 3, 7, 14, 28, 56, 365, 365]);
    assert.equal(cardInterval(4, [2, 5, 10, 20]), 40);
  });

  it('goes past the last step when remembered, up to step 10', () => {
    assert.deepEqual(reviewCard(cached({ reviewStep: 3 }), 'remembered', 4, 'ev', now).schedule, { reviewStep: 4, nextReviewAt: at(28) });
    assert.deepEqual(reviewCard(cached({ reviewStep: 10 }), 'remembered', 4, 'ev', now).schedule, { reviewStep: 10, nextReviewAt: at(365) });
  });

  it('brings a confident miss back sooner and steps a confident blur down', () => {
    assert.deepEqual(reviewCard(cached({ reviewStep: 5 }), 'forgot', 5, 'ev', now).schedule, { reviewStep: 0, nextReviewAt: at(0, 12) });
    assert.deepEqual(reviewCard(cached({ reviewStep: 5 }), 'forgot', 2, 'ev', now).schedule, { reviewStep: 0, nextReviewAt: at(1) });
    assert.deepEqual(reviewCard(cached({ reviewStep: 5 }), 'blurred', 4, 'ev', now).schedule, { reviewStep: 4, nextReviewAt: at(1) });
    assert.deepEqual(reviewCard(cached({ reviewStep: 5 }), 'blurred', 2, 'ev', now).schedule, { reviewStep: 5, nextReviewAt: at(1) });
  });
});
