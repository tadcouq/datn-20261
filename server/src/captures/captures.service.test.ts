import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CapturesService } from './captures.service';

const key = '8f1d3a52-6f53-4c5e-9d5a-1c1b2f0e7a10';
const slideId = '2907479c-67b6-45ae-a7d1-90a320fab919';
const candidate = { id: slideId, deckId: 'deck', index: 1, deckFileName: 'a.pdf', excerpt: '', score: 0.8, thumbnailUrl: 'https://cdn/t.jpg' };
const input = { takenAt: '2026-10-31T08:00:00.000Z', ocrText: ' hồi quy tuyến tính ', ocrSource: 'APPLE_VISION' as const };

function capture(overrides: Record<string, unknown> = {}) {
  return {
    id: 'capture-1', ownerId: 'owner', weekId: 'week', slideId: null, takenAt: new Date(input.takenAt),
    ocrText: 'hồi quy tuyến tính', ocrSource: 'APPLE_VISION', matchScore: 0.8, matchStatus: 'SUGGESTED',
    note: null, createdAt: new Date(), updatedAt: new Date(), ...overrides
  };
}

function harness(options: {
  candidates?: typeof candidate[];
  record?: Record<string, unknown> | null;
  existing?: ReturnType<typeof capture> | null;
  slide?: { id: string } | null;
  acceptedCards?: number;
  mode?: 'FULL' | 'PHOTO_NOTES' | 'TUTOR_FREE';
  failGeneration?: boolean;
} = {}) {
  const created: any[] = [];
  const records: any[] = [];
  const updates: any[] = [];
  const regenerated: any[] = [];
  const slideQueries: any[] = [];
  const prisma: any = {
    idempotencyRecord: {
      findUnique: async () => options.record ?? null,
      deleteMany: async () => ({ count: 0 }),
      create: async ({ data }: any) => { records.push(data); return data; }
    },
    capture: {
      create: async ({ data }: any) => { created.push(data); return capture({ ...data, id: 'capture-1' }); },
      findFirst: async () => options.existing ?? null,
      update: async ({ data }: any) => { updates.push(data); return capture({ ...options.existing, ...data }); }
    },
    slide: { findFirst: async (args: any) => (slideQueries.push(args.where), options.slide ?? null) },
    card: { count: async () => options.acceptedCards ?? 0 },
    $transaction: async (action: any) => action(prisma)
  };
  const candidates = options.candidates ?? [];
  let matched = 0;
  const slides = {
    matchInWeek: async () => (matched++, { confidence: candidates.length ? 'HIGH' : 'LOW', bestScore: candidates[0]?.score ?? null, candidates })
  };
  const cardGeneration = { regenerate: async (target: any) => {
    regenerated.push(target);
    if (options.failGeneration) throw new Error('database down');
    return null;
  } };
  const service = new CapturesService(
    prisma,
    { assertWeekOwner: async () => ({ course: { mode: options.mode ?? 'FULL' } }) } as any,
    slides as any,
    cardGeneration as any
  );
  return { service, created, records, updates, regenerated, slideQueries, matched: () => matched };
}

describe('CapturesService.create', () => {
  it('stores OCR text and suggests slides without attaching one', async () => {
    const { service, created, records } = harness({ candidates: [candidate] });

    const result = await service.create('owner', 'week', key, input);

    assert.equal(created[0].matchStatus, 'SUGGESTED');
    assert.equal(created[0].ocrText, 'hồi quy tuyến tính');
    assert.equal(created[0].slideId, undefined);
    assert.equal(result.match.candidates.length, 1);
    assert.equal(records[0].response.kind, 'CAPTURE_CREATE');
  });

  it('stays PENDING when the week has nothing to match yet', async () => {
    const { service, created } = harness();
    const result = await service.create('owner', 'week', key, { ...input, ocrText: '', ocrSource: 'NONE' });
    assert.equal(created[0].matchStatus, 'PENDING');
    assert.deepEqual(result.match.candidates, []);
  });

  it('replays the same request and rejects a reused key with another payload', async () => {
    const first = harness({ candidates: [candidate] });
    await first.service.create('owner', 'week', key, input);
    const record = { ...first.records[0], expiresAt: new Date(Date.now() + 60_000) };

    const replay = harness({ record, existing: capture(), candidates: [candidate] });
    const replayed = await replay.service.create('owner', 'week', key, input);
    assert.equal(replayed.id, 'capture-1');
    assert.equal(replay.created.length, 0);

    await assert.rejects(
      replay.service.create('owner', 'week', key, { ...input, ocrText: 'khác' }),
      (error: any) => error.getResponse().code === 'IDEMPOTENCY_KEY_REUSED'
    );
  });
});

describe('CapturesService.create by course mode', () => {
  it('stores a PHOTO_NOTES capture as NONE without matching and starts card generation', async () => {
    const { service, created, regenerated, matched } = harness({ mode: 'PHOTO_NOTES', candidates: [candidate] });
    const result = await service.create('owner', 'week', key, input);
    assert.equal(created[0].matchStatus, 'NONE');
    assert.equal(result.matchStatus, 'NONE');
    assert.deepEqual(result.match.candidates, []);
    assert.equal(matched(), 0);
    assert.equal(regenerated.length, 1);
    assert.equal(regenerated[0].id, 'capture-1');
  });

  it('keeps a PHOTO_NOTES capture without text, and one whose generation could not start', async () => {
    const empty = harness({ mode: 'PHOTO_NOTES' });
    const result = await empty.service.create('owner', 'week', key, { ...input, ocrText: '', ocrSource: 'NONE' });
    assert.equal(result.matchStatus, 'NONE');
    // regenerate() itself skips the job when there is no source text.
    assert.equal(empty.regenerated[0].ocrText, '');

    const failing = harness({ mode: 'PHOTO_NOTES', failGeneration: true });
    assert.equal((await failing.service.create('owner', 'week', key, input)).id, 'capture-1');
  });

  it('refuses a capture in a TUTOR_FREE course', async () => {
    const { service, created } = harness({ mode: 'TUTOR_FREE' });
    await assert.rejects(
      service.create('owner', 'week', key, input),
      (error: any) => error.getStatus() === 409 && error.getResponse().code === 'COURSE_MODE_UNSUPPORTED'
    );
    assert.equal(created.length, 0);
  });

  it('leaves FULL captures to the slide confirmation step', async () => {
    const { service, regenerated } = harness({ mode: 'FULL', candidates: [candidate] });
    await service.create('owner', 'week', key, input);
    assert.equal(regenerated.length, 0);
  });
});

describe('CapturesService.confirm', () => {
  it('confirms a slide of the same week', async () => {
    const { service, updates, regenerated } = harness({ existing: capture(), slide: { id: slideId } });
    const result = await service.confirm('owner', 'capture-1', { slideId });
    assert.deepEqual(updates[0], { slideId, matchStatus: 'CONFIRMED' });
    assert.equal(result.matchStatus, 'CONFIRMED');
    assert.equal(regenerated.length, 1);
    assert.equal(regenerated[0].slideId, slideId);
  });

  it('accepts a slide from any week of the same course and keeps the capture in its week', async () => {
    const { service, updates, slideQueries } = harness({ existing: capture(), slide: { id: slideId } });
    await service.confirm('owner', 'capture-1', { slideId });
    assert.deepEqual(slideQueries[0], {
      id: slideId,
      deck: { status: 'READY', week: { course: { ownerId: 'owner', weeks: { some: { id: 'week' } } } } }
    });
    assert.equal(updates[0].weekId, undefined);
  });

  it('records "Không thuộc slide" as NONE and is idempotent', async () => {
    const { service, updates } = harness({ existing: capture() });
    await service.confirm('owner', 'capture-1', { slideId: null });
    assert.deepEqual(updates[0], { slideId: null, matchStatus: 'NONE' });

    const again = harness({ existing: capture({ matchStatus: 'NONE' }) });
    await again.service.confirm('owner', 'capture-1', { slideId: null });
    assert.equal(again.updates.length, 0);
    assert.equal(again.regenerated.length, 0);
  });

  it('rejects a slide outside the week and changes after a Card was accepted', async () => {
    await assert.rejects(
      harness({ existing: capture(), slide: null }).service.confirm('owner', 'capture-1', { slideId }),
      (error: any) => error.getResponse().code === 'CAPTURE_SLIDE_NOT_IN_WEEK'
    );
    await assert.rejects(
      harness({ existing: capture(), slide: { id: slideId }, acceptedCards: 1 }).service.confirm('owner', 'capture-1', { slideId }),
      (error: any) => error.getResponse().code === 'CAPTURE_HAS_ACCEPTED_CARDS'
    );
  });

  it('hides captures of other users', async () => {
    await assert.rejects(
      harness({ existing: null }).service.confirm('intruder', 'capture-1', { slideId: null }),
      (error: any) => error.getResponse().code === 'CAPTURE_NOT_FOUND'
    );
  });
});
