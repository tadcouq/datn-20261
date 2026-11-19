import 'reflect-metadata';
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { CoursesService } from '../courses/courses.service';
import { SharedService } from './shared.service';

type Row = Record<string, any>;

/** Minimal where-matcher: equality, { not }, and nested relation objects. */
function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, expected]) => {
    const actual = row[key];
    if (expected !== null && typeof expected === 'object' && !(expected instanceof Date)) {
      if ('not' in expected) return actual !== expected.not;
      return actual !== undefined && actual !== null && matches(actual, expected);
    }
    return actual === expected;
  });
}

const owner = { id: 'owner', displayName: 'An', email: 'an@example.com', deletedAt: null };
const quiet = { id: 'quiet', displayName: null, email: 'quiet@example.com', deletedAt: null };
const viewer = { id: 'viewer', displayName: 'Bình', email: 'binh@example.com', deletedAt: null };
const gone = { id: 'gone', displayName: 'Cũ', email: 'gone@example.com', deletedAt: new Date() };

function course(id: string, over: Row = {}): Row {
  const row: Row = {
    id, title: `Môn ${id}`, code: null, mode: 'FULL', sharedWithServer: true, archivedAt: null,
    ownerId: owner.id, owner, startDate: new Date('2026-11-02'), totalWeeks: 1, createdAt: new Date(), updatedAt: new Date(), ...over
  };
  if (over.owner) row.ownerId = over.owner.id;
  row.weeks = [{ id: `w-${id}`, index: 1, title: 'Tuần 1', startDate: row.startDate, endDate: row.startDate, course: row }];
  return row;
}

const courses = () => [
  course('shared'),
  course('private', { sharedWithServer: false }),
  course('archived', { archivedAt: new Date() }),
  course('tutor', { mode: 'TUTOR_FREE' }),
  course('notes', { mode: 'PHOTO_NOTES', owner: quiet }),
  course('mine', { owner: viewer }),
  course('orphan', { owner: gone })
];

function harness(opts: { courseSharing?: boolean } = {}) {
  const all = courses();
  const weeks = all.flatMap((c) => c.weeks);
  const settings = { courseSharing: opts.courseSharing ?? true };
  const weekOf = (id: string) => weeks.find((w) => w.id === `w-${id}`)!;
  const decks = [
    { id: 'd-ready', weekId: 'w-shared', fileName: 'a.pdf', status: 'READY', pageCount: 3, byteSize: 99, errorCode: null, createdAt: new Date(), _count: { slides: 3 } },
    { id: 'd-failed', weekId: 'w-shared', fileName: 'b.pdf', status: 'FAILED', pageCount: null, byteSize: 9, errorCode: 'X', createdAt: new Date(), _count: { slides: 0 } }
  ];
  const cards = [
    { id: 'c-ok', weekId: 'w-shared', ownerId: owner.id, state: 'ACCEPTED', front: 'Q', back: 'A', slideId: 's1', sourceQuote: 'ocr text', nextReviewAt: new Date(), createdAt: new Date() },
    { id: 'c-draft', weekId: 'w-shared', ownerId: owner.id, state: 'DRAFT', front: 'Q2', back: 'A2', slideId: null, createdAt: new Date() },
    { id: 'c-rej', weekId: 'w-shared', ownerId: owner.id, state: 'REJECTED', front: 'Q3', back: 'A3', slideId: null, createdAt: new Date() }
  ];
  const prisma: any = {
    serverSetting: { findUnique: async () => settings, upsert: async () => settings },
    course: {
      findMany: async ({ where }: any) => all.filter((c) => matches(c, where)).map((c) => ({ ...c, _count: { weeks: c.weeks.length } })),
      findFirst: async ({ where }: any) => all.find((c) => matches(c, where)) ?? null,
      update: async ({ where, data }: any) => Object.assign(all.find((c) => c.id === where.id)!, data)
    },
    week: { findFirst: async ({ where }: any) => weeks.find((w) => matches(w, where)) ?? null },
    deck: { findMany: async ({ where }: any) => decks.filter((d) => matches(d, where)) },
    card: {
      findMany: async ({ where, select }: any) => cards.filter((c) => matches(c, where))
        .map((c) => Object.fromEntries(Object.keys(select).map((key) => [key, (c as Row)[key]])))
    }
  };
  const slides: any = {
    listInWeek: async (weekId: string) => weekId === 'w-shared'
      ? [{ id: 's1', deckId: 'd-ready', index: 1, deckFileName: 'a.pdf', excerpt: 'hello', score: null, thumbnailUrl: 'https://s3/thumb' }]
      : []
  };
  const config: any = { get: () => 52 };
  return {
    shared: new SharedService(prisma, slides),
    courses: new CoursesService(prisma, config),
    settings, weekOf
  };
}

const code = (error: any) => error.getResponse().code;

describe('CoursesService.update (share with the server)', () => {
  it('lets the owner switch sharing on and off and returns the flag', async () => {
    const h = harness();
    assert.equal((await h.courses.update('owner', 'private', { sharedWithServer: true })).sharedWithServer, true);
    assert.equal((await h.courses.update('owner', 'private', { sharedWithServer: false })).sharedWithServer, false);
  });

  it('rejects TUTOR_FREE courses with COURSE_MODE_UNSUPPORTED', async () => {
    await assert.rejects(harness().courses.update('owner', 'tutor', { sharedWithServer: true }),
      (error: any) => error.getStatus() === 409 && code(error) === 'COURSE_MODE_UNSUPPORTED');
  });

  it('answers 404 for another user or an archived course', async () => {
    const h = harness();
    await assert.rejects(h.courses.update('viewer', 'shared', { sharedWithServer: false }), (e: any) => code(e) === 'COURSE_NOT_FOUND');
    await assert.rejects(h.courses.update('owner', 'archived', { sharedWithServer: false }), (e: any) => code(e) === 'COURSE_NOT_FOUND');
  });

  it('keeps owner-only access: a member cannot use the owner week check on a shared course', async () => {
    const h = harness();
    await assert.rejects(h.courses.assertWeekOwner('viewer', 'w-shared'), (e: any) => code(e) === 'WEEK_NOT_FOUND');
    await assert.rejects(h.courses.get('viewer', 'shared'), (e: any) => code(e) === 'COURSE_NOT_FOUND');
    assert.equal((await h.courses.assertWeekOwner('owner', 'w-shared')).id, 'w-shared');
  });
});

describe('SharedService', () => {
  let h: ReturnType<typeof harness>;
  beforeEach(() => { h = harness(); });

  it('lists only shared, live, non-TUTOR_FREE courses of other members, without emails', async () => {
    const list = await h.shared.listCourses('viewer');
    assert.deepEqual(list.map((c) => c.id).sort(), ['notes', 'shared']);
    const notes = list.find((c) => c.id === 'notes')!;
    assert.equal(notes.ownerName, 'Thành viên');
    assert.deepEqual(Object.keys(notes).sort(), ['code', 'id', 'mode', 'organization', 'ownerName', 'title', 'weekCount']);
    assert.ok(!JSON.stringify(list).includes('@'));
  });

  it('returns the course with its weeks', async () => {
    const detail = await h.shared.getCourse('viewer', 'shared');
    assert.equal(detail.ownerName, 'An');
    assert.deepEqual(detail.weeks.map((w: any) => w.id), ['w-shared']);
    assert.ok(!('ownerId' in detail) && !('owner' in detail));
  });

  it('answers 404 for non-shared, archived, TUTOR_FREE, own and deleted-owner courses', async () => {
    for (const id of ['private', 'archived', 'tutor', 'mine', 'orphan', 'nope']) {
      await assert.rejects(h.shared.getCourse('viewer', id), (e: any) => e.getStatus() === 404 && code(e) === 'COURSE_NOT_FOUND', id);
      await assert.rejects(h.shared.listDecks('viewer', `w-${id}`), (e: any) => code(e) === 'WEEK_NOT_FOUND', id);
      await assert.rejects(h.shared.listSlides('viewer', `w-${id}`), (e: any) => code(e) === 'WEEK_NOT_FOUND', id);
      await assert.rejects(h.shared.listCards('viewer', `w-${id}`), (e: any) => code(e) === 'WEEK_NOT_FOUND', id);
    }
  });

  it('shows only READY decks and their slide thumbnails', async () => {
    const decks = await h.shared.listDecks('viewer', 'w-shared');
    assert.deepEqual(decks.map((d) => d.id), ['d-ready']);
    assert.deepEqual(Object.keys(decks[0]!).sort(), ['createdAt', 'fileName', 'id', 'pageCount', 'slideCount', 'weekId']);
    const slides = await h.shared.listSlides('viewer', 'w-shared');
    assert.deepEqual(slides, [{ id: 's1', deckId: 'd-ready', index: 1, deckFileName: 'a.pdf', excerpt: 'hello', thumbnailUrl: 'https://s3/thumb' }]);
  });

  it('shows only ACCEPTED cards, without schedule, capture link or source quote', async () => {
    const cards = await h.shared.listCards('viewer', 'w-shared');
    assert.deepEqual(cards, [{ id: 'c-ok', weekId: 'w-shared', slideId: 's1', front: 'Q', back: 'A' }]);
  });

  it('hides everything while the host switch is off, and keeps each course flag', async () => {
    h.settings.courseSharing = false;
    assert.deepEqual(await h.shared.listCourses('viewer'), []);
    await assert.rejects(h.shared.getCourse('viewer', 'shared'), (e: any) => code(e) === 'COURSE_NOT_FOUND');
    await assert.rejects(h.shared.listDecks('viewer', 'w-shared'), (e: any) => code(e) === 'WEEK_NOT_FOUND');
    await assert.rejects(h.shared.listCards('viewer', 'w-shared'), (e: any) => code(e) === 'WEEK_NOT_FOUND');
    assert.equal((await h.courses.get('owner', 'shared')).sharedWithServer, true);
    h.settings.courseSharing = true;
    assert.equal((await h.shared.listCourses('viewer')).length, 2);
  });

  it('treats a missing settings row as sharing on', async () => {
    const prisma: any = { serverSetting: { findUnique: async () => null }, course: { findMany: async () => [] } };
    assert.deepEqual(await new SharedService(prisma, {} as any).listCourses('viewer'), []);
  });
});
