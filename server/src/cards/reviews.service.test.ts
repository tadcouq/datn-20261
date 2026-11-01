import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ReviewsService } from './reviews.service';

const DAY = 86_400_000;
const t0 = Date.parse('2026-11-01T08:00:00.000Z');
const iso = (ms: number) => new Date(ms).toISOString();

function event(overrides: Record<string, unknown> = {}) {
  return {
    cardId: 'card-1', deviceEventId: 'ev-1', reviewedAt: iso(t0), confidence: 4, grade: 'remembered' as const,
    stepBefore: 0, stepAfter: 1, nextReviewAt: iso(t0 + 3 * DAY), ...overrides
  };
}

function harness(cards: Array<{ id: string; state?: string }>, stored: Array<{ cardId: string; deviceEventId: string; reviewedAt: Date }> = []) {
  const created: any[] = [];
  const updates: any[] = [];
  const known = new Map(cards.map((card) => [card.id, { reviewStep: 0, nextReviewAt: new Date(t0), state: 'ACCEPTED', ...card }]));
  const prisma: any = {
    card: {
      findMany: async ({ where }: any) => [...known.values()]
        .filter((card) => where.id.in.includes(card.id) && card.state === where.state),
      update: async ({ where, data }: any) => {
        updates.push({ id: where.id, ...data });
        const card = { ...known.get(where.id)!, ...data };
        known.set(where.id, card);
        return card;
      }
    },
    cardReview: {
      findMany: async ({ where }: any) => stored.filter((review) => where.cardId.in.includes(review.cardId)),
      createMany: async ({ data }: any) => {
        const fresh = data.filter((row: any) => !stored.some((s) => s.cardId === row.cardId && s.deviceEventId === row.deviceEventId));
        created.push(...fresh);
        return { count: fresh.length };
      }
    },
    $transaction: async (action: any) => action(prisma)
  };
  return { service: new ReviewsService(prisma), created, updates };
}

describe('ReviewsService.sync', () => {
  it('stores new events and moves the card to the schedule of the latest one', async () => {
    const { service, created, updates } = harness([{ id: 'card-1' }]);
    const result = await service.sync('owner', [
      event({ deviceEventId: 'ev-2', reviewedAt: iso(t0 + DAY), stepBefore: 1, stepAfter: 2, nextReviewAt: iso(t0 + 8 * DAY) }),
      event()
    ], new Date(t0 + 2 * DAY));
    assert.equal(result.accepted, 2);
    assert.equal(result.duplicates, 0);
    assert.equal(result.skipped, 0);
    assert.equal(created.length, 2);
    assert.deepEqual(updates, [{ id: 'card-1', reviewStep: 2, nextReviewAt: new Date(t0 + 8 * DAY) }]);
    assert.deepEqual(result.cards, [{ id: 'card-1', reviewStep: 2, nextReviewAt: new Date(t0 + 8 * DAY) }]);
  });

  it('counts resent events as duplicates and does not rewind the schedule with older events', async () => {
    const stored = [{ cardId: 'card-1', deviceEventId: 'ev-new', reviewedAt: new Date(t0 + DAY) }];
    const { service, updates } = harness([{ id: 'card-1' }], stored);
    const result = await service.sync('owner', [
      event({ deviceEventId: 'ev-new', reviewedAt: iso(t0 + DAY) }),
      event({ deviceEventId: 'ev-old' }),
      event({ deviceEventId: 'ev-old' })
    ], new Date(t0 + 2 * DAY));
    assert.equal(result.accepted, 1);
    assert.equal(result.duplicates, 2);
    assert.deepEqual(updates, []);
  });

  it('skips events for cards that are missing, foreign or not accepted', async () => {
    const { service, created } = harness([{ id: 'card-1', state: 'DRAFT' }]);
    const result = await service.sync('owner', [event(), event({ cardId: 'card-x', deviceEventId: 'ev-2' })], new Date(t0 + DAY));
    assert.deepEqual([result.accepted, result.duplicates, result.skipped], [0, 0, 2]);
    assert.equal(created.length, 0);
  });

  it('rejects inconsistent events', async () => {
    const { service } = harness([{ id: 'card-1' }]);
    const now = new Date(t0);
    const invalid = (input: Record<string, unknown>) => assert.rejects(
      service.sync('owner', [event(input)], now),
      (error: any) => error.getResponse().code === 'VALIDATION_FAILED'
    );
    await invalid({ reviewedAt: iso(t0 + DAY) });
    await invalid({ nextReviewAt: iso(t0 - 1) });
    await invalid({ nextReviewAt: iso(t0 + 400 * DAY) });
    await invalid({ grade: 'forgot', stepAfter: 2 });
  });
});
