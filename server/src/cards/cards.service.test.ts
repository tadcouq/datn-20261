import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CardGenerationService } from './card-generation.service';
import { CardsService } from './cards.service';

const week = { id: 'week', index: 3, title: 'Tuần 3', course: { id: 'course', title: 'ML', code: null } };

function card(overrides: Record<string, unknown> = {}) {
  return {
    id: 'card-1', ownerId: 'owner', weekId: 'week', captureId: 'capture-1', slideId: null, front: 'Q', back: 'A',
    sourceQuote: 'q', state: 'DRAFT', flag: 'OK', promptVersion: 'cards-v1', generator: 'FAKE:fake',
    reviewStep: 0, nextReviewAt: null, createdAt: new Date(), updatedAt: new Date(), week, ...overrides
  };
}

function cardsHarness(existing: ReturnType<typeof card> | null) {
  const updates: any[] = [];
  const prisma: any = {
    card: {
      findFirst: async () => existing,
      update: async ({ data }: any) => { updates.push(data); return { ...existing, ...data }; }
    }
  };
  return { service: new CardsService(prisma, {} as any), updates };
}

describe('CardsService.update', () => {
  it('accepts a draft and schedules the first review in a day', async () => {
    const { service, updates } = cardsHarness(card());
    const before = Date.now();
    const result = await service.update('owner', 'card-1', { action: 'ACCEPT', front: ' Q sửa ' });
    assert.equal(result.state, 'ACCEPTED');
    assert.equal(updates[0].front, 'Q sửa');
    assert.equal(updates[0].reviewStep, 0);
    const due = updates[0].nextReviewAt.getTime() - before;
    assert.ok(due >= 86_400_000 && due < 86_400_000 + 5_000);
  });

  it('is idempotent and lets accepted cards be edited without resetting their schedule', async () => {
    const accepted = cardsHarness(card({ state: 'ACCEPTED', reviewStep: 2 }));
    await accepted.service.update('owner', 'card-1', { action: 'ACCEPT' });
    assert.equal(accepted.updates.length, 0);
    await accepted.service.update('owner', 'card-1', { action: 'ACCEPT', back: 'B mới' });
    assert.deepEqual(accepted.updates[0], { back: 'B mới' });

    const rejected = cardsHarness(card({ state: 'REJECTED' }));
    await rejected.service.update('owner', 'card-1', { action: 'REJECT' });
    assert.equal(rejected.updates.length, 0);
  });

  it('rejects drafts but not accepted cards, and never revives rejected ones', async () => {
    const draft = cardsHarness(card());
    assert.equal((await draft.service.update('owner', 'card-1', { action: 'REJECT' })).state, 'REJECTED');
    await assert.rejects(
      cardsHarness(card({ state: 'ACCEPTED' })).service.update('owner', 'card-1', { action: 'REJECT' }),
      (error: any) => error.getResponse().code === 'CARD_INVALID_TRANSITION'
    );
    await assert.rejects(
      cardsHarness(card({ state: 'REJECTED' })).service.update('owner', 'card-1', { action: 'ACCEPT' }),
      (error: any) => error.getResponse().code === 'CARD_INVALID_TRANSITION'
    );
    await assert.rejects(
      cardsHarness(null).service.update('intruder', 'card-1', { action: 'ACCEPT' }),
      (error: any) => error.getResponse().code === 'CARD_NOT_FOUND'
    );
  });
});

describe('CardsService.due', () => {
  it('lists accepted cards that are due, earliest first, capped at the limit', async () => {
    let query: any;
    const prisma: any = { card: { findMany: async (args: any) => { query = args; return [card({ state: 'ACCEPTED' })]; } } };
    const now = new Date('2026-11-01T08:00:00Z');
    const result = await new CardsService(prisma, {} as any).due('owner', 4, now);
    assert.equal(result[0]!.id, 'card-1');
    assert.equal(query.where.ownerId, 'owner');
    assert.equal(query.where.state, 'ACCEPTED');
    assert.deepEqual(query.where.nextReviewAt, { lte: now });
    assert.deepEqual(query.orderBy, [{ nextReviewAt: 'asc' }, { id: 'asc' }]);
    assert.equal(query.take, 4);
  });
});

describe('CardsService.generations', () => {
  it('reports only the latest pending or failed job per capture', async () => {
    const at = (minutes: number) => new Date(Date.now() - minutes * 60_000);
    const prisma: any = {
      processingJob: {
        findMany: async () => [
          { id: 'j3', refId: 'c1', status: 'SUCCEEDED', createdAt: at(1) },
          { id: 'j2', refId: 'c1', status: 'FAILED', createdAt: at(5) },
          { id: 'j4', refId: 'c2', status: 'FAILED', errorCode: 'AI_PROVIDER_AUTH_FAILED', createdAt: at(2) },
          { id: 'j5', refId: 'c3', status: 'RUNNING', createdAt: at(1) }
        ]
      },
      capture: {
        findMany: async ({ where }: any) => where.id.in
          .filter((id: string) => id !== 'c3')
          .map((id: string) => ({ id, weekId: 'week', takenAt: at(10), week }))
      }
    };
    const result = await new CardsService(prisma, {} as any).generations('owner');
    assert.deepEqual(result.map((job) => [job.jobId, job.status, job.week.title]), [['j4', 'FAILED', 'Tuần 3']]);
  });
});

describe('CardsService.generate', () => {
  function generateHarness(capture: Record<string, unknown> | null, active: unknown = null, hasSource = true) {
    const prisma: any = { capture: { findFirst: async () => capture } };
    const generation: any = {
      activeJob: async () => active,
      hasSource: async () => hasSource,
      regenerate: async () => ({ id: 'job', status: 'QUEUED', attempts: 0, errorCode: null, errorMessage: null, createdAt: new Date() })
    };
    return new CardsService(prisma, generation);
  }
  const confirmed = { id: 'c1', weekId: 'week', matchStatus: 'CONFIRMED', takenAt: new Date(), week };

  it('queues a new generation for a confirmed capture', async () => {
    assert.equal((await generateHarness(confirmed).generate('owner', 'c1')).status, 'QUEUED');
  });

  it('refuses unconfirmed, busy or empty captures', async () => {
    const code = (promise: Promise<unknown>, expected: string) =>
      assert.rejects(promise, (error: any) => error.getResponse().code === expected);
    await code(generateHarness({ ...confirmed, matchStatus: 'SUGGESTED' }).generate('owner', 'c1'), 'CAPTURE_NOT_CONFIRMED');
    await code(generateHarness(confirmed, { id: 'running' }).generate('owner', 'c1'), 'CARD_GENERATION_IN_PROGRESS');
    await code(generateHarness(confirmed, null, false).generate('owner', 'c1'), 'CARD_SOURCE_EMPTY');
    await code(generateHarness(null).generate('owner', 'c1'), 'CAPTURE_NOT_FOUND');
  });
});

describe('CardGenerationService.regenerate', () => {
  function generationHarness(options: { slideText?: string; enqueueFails?: boolean } = {}) {
    const events: string[] = [];
    const prisma: any = {
      slide: { findUnique: async () => ({ text: options.slideText ?? '' }) },
      processingJob: {
        findMany: async () => [{ id: 'old-job' }],
        updateMany: async ({ data }: any) => { events.push(`cancel:${data.status}`); return { count: 1 }; },
        create: async ({ data }: any) => { events.push(`create:${data.kind}`); return { id: 'new-job', status: 'QUEUED', ...data }; },
        update: async ({ data }: any) => { events.push(`update:${data.status}:${data.errorCode}`); return { id: 'new-job', ...data }; }
      },
      card: { deleteMany: async ({ where }: any) => { events.push(`delete:${where.state}`); return { count: 2 }; } },
      $transaction: async (action: any) => action(prisma)
    };
    const queue: any = {
      remove: async (id: string) => { events.push(`remove:${id}`); return true; },
      enqueueCardGeneration: async (job: any) => {
        if (options.enqueueFails) throw new Error('redis down');
        events.push(`enqueue:${job.processingJobId}`);
      }
    };
    return { service: new CardGenerationService(prisma, queue), events };
  }
  const target = { id: 'c1', ownerId: 'owner', slideId: 'slide', ocrText: '' };

  it('cancels old jobs, drops drafts and queues a new job', async () => {
    const { service, events } = generationHarness({ slideText: 'Nội dung slide' });
    const job = await service.regenerate(target);
    assert.equal(job?.id, 'new-job');
    assert.deepEqual(events, ['cancel:CANCELLED', 'delete:DRAFT', 'create:CARD_GENERATION', 'remove:old-job', 'enqueue:new-job']);
  });

  it('only clears drafts when there is no source text', async () => {
    const { service, events } = generationHarness();
    assert.equal(await service.regenerate(target), null);
    assert.ok(!events.some((event) => event.startsWith('create')));
  });

  it('marks the job FAILED when the queue is unreachable', async () => {
    const { service, events } = generationHarness({ slideText: 'x y', enqueueFails: true });
    const job = await service.regenerate(target);
    assert.equal(job?.status, 'FAILED');
    assert.equal(events.at(-1), 'update:FAILED:CARD_ENQUEUE_FAILED');
  });
});
