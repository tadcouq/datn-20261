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

  it('rejects drafts and accepted cards, and never revives rejected ones', async () => {
    const draft = cardsHarness(card());
    assert.equal((await draft.service.update('owner', 'card-1', { action: 'REJECT' })).state, 'REJECTED');
    // The learner drops an accepted card from the schedule; its review history stays.
    const accepted = cardsHarness(card({ state: 'ACCEPTED', reviewStep: 2 }));
    assert.equal((await accepted.service.update('owner', 'card-1', { action: 'REJECT' })).state, 'REJECTED');
    assert.deepEqual(accepted.updates[0], { state: 'REJECTED' });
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

describe('CardsService.list', () => {
  it('pages by cursor in a stable newest-first order', async () => {
    const queries: any[] = [];
    const prisma: any = { card: { findMany: async (args: any) => { queries.push(args); return [card({ state: 'ACCEPTED' })]; } } };
    const service = new CardsService(prisma, {} as any);
    await service.list('owner', { state: 'ACCEPTED' });
    const cursor = '00000000-0000-4000-8000-000000000001';
    await service.list('owner', { state: 'ACCEPTED', cursor });
    assert.deepEqual(queries[0].orderBy, [{ createdAt: 'desc' }, { id: 'desc' }]);
    assert.equal(queries[0].take, 500);
    assert.equal(queries[0].cursor, undefined);
    assert.deepEqual(queries[1].cursor, { id: cursor });
    assert.equal(queries[1].skip, 1);
    assert.equal(queries[1].where.ownerId, 'owner');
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
          { id: 'j5', refId: 'c3', status: 'RUNNING', createdAt: at(1) },
          { id: 'j6', refId: 's1', status: 'QUEUED', createdAt: at(1) }
        ]
      },
      slide: {
        findMany: async ({ where }: any) => where.id.in.filter((id: string) => id === 's1')
          .map((id: string) => ({ id, index: 4, deck: { weekId: 'week', week } }))
      },
      capture: {
        findMany: async ({ where }: any) => where.id.in
          .filter((id: string) => id.startsWith('c') && id !== 'c3')
          .map((id: string) => ({ id, weekId: 'week', takenAt: at(10), week }))
      }
    };
    const result = await new CardsService(prisma, {} as any).generations('owner');
    assert.deepEqual(result.map((job) => [job.jobId, job.status, job.week.title, job.captureId, job.slideId]), [
      ['j4', 'FAILED', 'Tuần 3', 'c2', null],
      ['j6', 'QUEUED', 'Tuần 3', null, 's1']
    ]);
    assert.equal(result[1]!.slideIndex, 4);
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
  function generationHarness(options: { slideText?: string; enqueueFails?: boolean; onDevice?: boolean } = {}) {
    const events: string[] = [];
    const prisma: any = {
      slide: { findUnique: async () => ({ text: options.slideText ?? '' }) },
      processingJob: {
        findMany: async () => [{ id: 'old-job' }],
        updateMany: async ({ data }: any) => { events.push(`cancel:${data.status}`); return { count: 1 }; },
        create: async ({ data }: any) => {
          events.push(`create:${data.kind}${data.runsOnDevice ? ':device' : ''}`);
          return { id: 'new-job', status: 'QUEUED', ...data };
        },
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
    const ai: any = { runsOnDevice: async () => options.onDevice ?? false };
    return { service: new CardGenerationService(prisma, queue, ai), events };
  }
  const target = { id: 'c1', ownerId: 'owner', slideId: 'slide', ocrText: '' };

  it('cancels old jobs, drops drafts and queues a new job', async () => {
    const { service, events } = generationHarness({ slideText: 'Nội dung slide' });
    const job = await service.regenerate(target);
    assert.equal(job?.id, 'new-job');
    assert.deepEqual(events, ['cancel:CANCELLED', 'delete:DRAFT', 'create:CARD_GENERATION', 'remove:old-job', 'enqueue:new-job']);
  });

  it('leaves on-device jobs to the iPhone instead of the queue', async () => {
    const { service, events } = generationHarness({ slideText: 'Nội dung slide', onDevice: true });
    const job = await service.regenerate(target);
    assert.equal(job?.runsOnDevice, true);
    assert.deepEqual(events, ['cancel:CANCELLED', 'delete:DRAFT', 'create:CARD_GENERATION:device', 'remove:old-job']);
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

describe('CardsService on-device drafts', () => {
  const capture = { id: 'c1', ownerId: 'owner', weekId: 'week', slideId: 's1', ocrText: 'ghi chú bảng', slide: { text: 'Quang hợp tạo ra glucose và oxy' } };

  function deviceHarness(job: Record<string, unknown> | null, claimable = true, stored: string | null = 'APPLE_ON_DEVICE') {
    const events: string[] = [];
    let created: any[] = [];
    const prisma: any = {
      userAiProvider: { findUnique: async () => (stored ? { provider: stored } : null) },
      capture: { findFirst: async ({ where }: any) => (where.ownerId === 'owner' ? capture : null) },
      processingJob: {
        findFirst: async ({ where }: any) => (job && (!where.id || where.id === job.id) ? job : null),
        updateMany: async ({ where, data }: any) => {
          events.push(`job:${data.status}:${data.errorCode ?? ''}`);
          assert.deepEqual(where.status, { in: ['QUEUED', 'RUNNING'] });
          return { count: claimable ? 1 : 0 };
        }
      },
      card: {
        findMany: async ({ where }: any) => (where.state === 'DRAFT' && where.captureId
          ? created.map((data, index) => ({ ...card(data), id: `new-${index}` }))
          : [{ front: 'Quang hợp tạo ra gì?', captureId: 'other', state: 'ACCEPTED' }]),
        deleteMany: async () => { events.push('delete:DRAFT'); return { count: 1 }; },
        createMany: async ({ data }: any) => { created = data; return { count: data.length }; }
      },
      $transaction: async (action: any) => action(prisma)
    };
    return { service: new CardsService(prisma, {} as any), events, created: () => created };
  }
  const openJob = { id: 'job-1', ownerId: 'owner', status: 'QUEUED', runsOnDevice: true };

  it('hands the iPhone the source text, the open job and the fronts to avoid', async () => {
    const source = await deviceHarness(openJob).service.cardSource('owner', 'c1');
    assert.equal(source.jobId, 'job-1');
    assert.equal(source.slideText, capture.slide.text);
    assert.equal(source.ocrText, 'ghi chú bảng');
    assert.deepEqual(source.existingFronts, ['Quang hợp tạo ra gì?']);
    assert.equal(source.promptVersion, 'cards-v1-device');
    assert.equal(source.runtime, 'ON_DEVICE');
    const pcc = await deviceHarness(openJob, true, 'APPLE_PCC').service.cardSource('owner', 'c1');
    assert.equal(pcc.runtime, 'PCC');
    assert.equal(pcc.promptVersion, 'cards-v1-pcc');
    await assert.rejects(
      deviceHarness(openJob).service.cardSource('intruder', 'c1'),
      (error: any) => error.getResponse().code === 'CAPTURE_NOT_FOUND'
    );
  });

  it('stores device cards through the same quote and duplicate checks as the worker', async () => {
    const { service, events, created } = deviceHarness(openJob);
    const result = await service.submitDeviceDrafts('owner', 'c1', {
      jobId: 'job-1',
      cards: [
        { front: 'Quang hợp tạo ra gì?', back: 'Glucose và oxy', sourceQuote: 'tạo ra glucose và oxy' },
        { front: 'Sản phẩm phụ của quang hợp?', back: 'Oxy', sourceQuote: 'tạo ra glucose và oxy' },
        { front: 'Ai phát hiện?', back: 'Không rõ', sourceQuote: 'câu không có trong nguồn' }
      ]
    });
    assert.equal(result.status, 'SUCCEEDED');
    assert.deepEqual(events, ['job:SUCCEEDED:', 'delete:DRAFT']);
    assert.deepEqual(created().map((item: any) => [item.front, item.flag]), [
      ['Sản phẩm phụ của quang hợp?', 'OK'],
      ['Ai phát hiện?', 'SUSPECT']
    ]);
    assert.equal(created()[0].generator, 'APPLE_ON_DEVICE:apple-on-device');
    assert.equal(created()[0].promptVersion, 'cards-v1-device');
    assert.equal(result.cards.length, 2);
  });

  it('labels Private Cloud Compute cards with their own generator and prompt version', async () => {
    const { service, created } = deviceHarness(openJob, true, 'APPLE_PCC');
    await service.submitDeviceDrafts('owner', 'c1', {
      jobId: 'job-1',
      runtime: 'PCC',
      cards: [{ front: 'Sản phẩm của quang hợp?', back: 'Glucose và oxy', sourceQuote: 'tạo ra glucose và oxy' }]
    });
    assert.equal(created()[0].generator, 'APPLE_PCC:apple-pcc');
    assert.equal(created()[0].promptVersion, 'cards-v1-pcc');
  });

  it('refuses drafts from a runtime the user has since switched away from', async () => {
    const stale = (promise: Promise<unknown>) =>
      assert.rejects(promise, (error: any) => error.getResponse().code === 'CARD_GENERATION_STALE');
    await stale(deviceHarness(openJob, true, 'APPLE_PCC').service.submitDeviceDrafts('owner', 'c1', { jobId: 'job-1', cards: [] }));
    await stale(deviceHarness(openJob, true, 'APPLE_ON_DEVICE').service.submitDeviceDrafts('owner', 'c1', { jobId: 'job-1', runtime: 'PCC', cards: [] }));
  });

  it('records a device failure on the job', async () => {
    const { service, events } = deviceHarness(openJob);
    const result = await service.submitDeviceDrafts('owner', 'c1', { jobId: 'job-1', errorCode: 'APPLE_AI_UNAVAILABLE' });
    assert.equal(result.status, 'FAILED');
    assert.deepEqual(events, ['job:FAILED:APPLE_AI_UNAVAILABLE']);
  });

  it('refuses results for finished, cancelled, server-side or unknown jobs', async () => {
    const stale = (promise: Promise<unknown>) =>
      assert.rejects(promise, (error: any) => error.getResponse().code === 'CARD_GENERATION_STALE');
    await stale(deviceHarness({ ...openJob, status: 'CANCELLED' }).service.submitDeviceDrafts('owner', 'c1', { jobId: 'job-1', cards: [] }));
    await stale(deviceHarness(null).service.submitDeviceDrafts('owner', 'c1', { jobId: 'job-1', cards: [] }));
    // Cancelled by a newer confirm between the read and the write.
    const raced = deviceHarness(openJob, false);
    await stale(raced.service.submitDeviceDrafts('owner', 'c1', { jobId: 'job-1', cards: [{ front: 'Q', back: 'A', sourceQuote: '' }] }));
    assert.deepEqual(raced.events, ['job:SUCCEEDED:']);
  });
});

describe('CardsService.generateFromSlide', () => {
  function slideHarness(slide: Record<string, unknown> | null, options: { active?: unknown; onDevice?: boolean } = {}) {
    const prisma: any = { slide: { findFirst: async () => slide } };
    const generation: any = {
      activeJob: async () => options.active ?? null,
      generateForSlide: async (target: any) => {
        if (options.onDevice) throw Object.assign(new Error('device'), { getResponse: () => ({ code: 'CARD_SLIDE_ON_DEVICE_UNSUPPORTED' }) });
        return { id: 'job', status: 'QUEUED', attempts: 0, errorCode: null, errorMessage: null, createdAt: new Date(), runsOnDevice: false, target };
      }
    };
    return new CardsService(prisma, generation);
  }
  const slide = { id: 's1', index: 2, text: 'Hồi quy tuyến tính', deck: { weekId: 'week', week } };
  const code = (promise: Promise<unknown>, expected: string) =>
    assert.rejects(promise, (error: any) => error.getResponse().code === expected);

  it('queues a generation from the slide text', async () => {
    const result = await slideHarness(slide).generateFromSlide('owner', 's1');
    assert.deepEqual([result.status, result.slideId, result.captureId, result.weekId], ['QUEUED', 's1', null, 'week']);
  });

  it('refuses a missing, empty or busy slide and Apple Intelligence', async () => {
    await code(slideHarness(null).generateFromSlide('owner', 's1'), 'SLIDE_NOT_FOUND');
    await code(slideHarness({ ...slide, text: ' ' }).generateFromSlide('owner', 's1'), 'CARD_SOURCE_EMPTY');
    await code(slideHarness(slide, { active: { id: 'j' } }).generateFromSlide('owner', 's1'), 'CARD_GENERATION_IN_PROGRESS');
    await code(slideHarness(slide, { onDevice: true }).generateFromSlide('owner', 's1'), 'CARD_SLIDE_ON_DEVICE_UNSUPPORTED');
  });
});

describe('CardsService.createManual', () => {
  function manualHarness(options: { week?: unknown; slide?: unknown } = {}) {
    const created: any[] = [];
    const prisma: any = {
      week: { findFirst: async () => options.week === undefined ? { id: 'week', courseId: 'course' } : options.week },
      slide: { findFirst: async ({ where }: any) => { created.push({ slideWhere: where }); return options.slide === undefined ? { id: 's1' } : options.slide; } },
      card: { create: async ({ data }: any) => { created.push(data); return card({ ...data, id: 'new' }); } }
    };
    return { service: new CardsService(prisma, {} as any), created };
  }

  it('stores the learner\'s own card as accepted and due tomorrow', async () => {
    const { service, created } = manualHarness();
    const before = Date.now();
    const result = await service.createManual('owner', 'week', { front: ' Q ', back: ' A ', slideId: 's1' });
    const data = created.at(-1);
    assert.equal(result.state, 'ACCEPTED');
    assert.deepEqual([data.front, data.back, data.slideId, data.generator, data.flag, data.sourceQuote, data.reviewStep],
      ['Q', 'A', 's1', 'MANUAL', 'OK', '', 0]);
    assert.ok(data.nextReviewAt.getTime() - before >= 86_400_000);
    // The slide must belong to the same course.
    assert.equal(created[0].slideWhere.deck.week.courseId, 'course');
  });

  it('refuses a foreign week, a slide of another course and blank text', async () => {
    const code = (promise: Promise<unknown>, expected: string) =>
      assert.rejects(promise, (error: any) => error.getResponse().code === expected);
    await code(manualHarness({ week: null }).service.createManual('owner', 'week', { front: 'Q', back: 'A' }), 'WEEK_NOT_FOUND');
    await code(manualHarness({ slide: null }).service.createManual('owner', 'week', { front: 'Q', back: 'A', slideId: 's9' }), 'SLIDE_NOT_FOUND');
    await code(manualHarness().service.createManual('owner', 'week', { front: '  ', back: 'A' }), 'VALIDATION_FAILED');
  });
});
