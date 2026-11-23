import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateCourseDto, ReorderWeeksDto, UpdateCourseDto } from './courses.dto';
import { CoursesService } from './courses.service';

const OWNER = 'owner';

/** In-memory courses and weeks with the Prisma calls the chapter operations make. */
function store(options: { children?: Record<string, number> } = {}) {
  const courses: any[] = [];
  const weeks: any[] = [];
  let n = 0;
  const now = new Date();
  const withWeeks = (course: any) => course && { ...course, weeks: weeks.filter((w) => w.courseId === course.id).sort((a, b) => a.index - b.index) };
  const findCourse = (where: any) => courses.find((c) => c.id === where.id && (!where.ownerId || c.ownerId === where.ownerId) && c.archivedAt === null);
  const childCount = (where: any) => async () => options.children?.[where] ?? 0;
  const prisma: any = {
    course: {
      create: async ({ data }: any) => {
        const course = { id: `course-${++n}`, archivedAt: null, sharedWithServer: false, organization: 'WEEK', createdAt: now, updatedAt: now, ...data, weeks: undefined };
        courses.push(course);
        for (const week of data.weeks.create) weeks.push({ id: `week-${++n}`, courseId: course.id, ...week });
        return withWeeks(course);
      },
      findFirst: async ({ where }: any) => withWeeks(findCourse(where)),
      update: async ({ where, data }: any) => {
        const course = courses.find((c) => c.id === where.id);
        for (const [k, v] of Object.entries(data)) course[k] = v && typeof v === 'object' && 'increment' in (v as any) ? course[k] + (v as any).increment : v;
        return withWeeks(course);
      }
    },
    week: {
      findFirst: async ({ where }: any) => {
        const week = weeks.find((w) => w.id === where.id);
        const course = week && findCourse({ id: week.courseId, ownerId: where.course?.ownerId });
        return week && course ? { ...week, course } : null;
      },
      create: async ({ data }: any) => { const week = { id: `week-${++n}`, ...data }; weeks.push(week); return week; },
      update: async ({ where, data }: any) => {
        const week = weeks.find((w) => w.id === where.id);
        if (data.index !== undefined && weeks.some((w) => w !== week && w.courseId === week.courseId && w.index === data.index)) throw new Error('unique [courseId, index]');
        Object.assign(week, data);
        return week;
      },
      delete: async ({ where }: any) => { weeks.splice(weeks.findIndex((w) => w.id === where.id), 1); }
    },
    deck: { count: childCount('deck') },
    capture: { count: childCount('capture') },
    card: { count: childCount('card') },
    tutorSession: { count: childCount('tutorSession') },
    $transaction: async (action: any) => action(prisma)
  };
  return { service: new CoursesService(prisma, { get: () => 5 } as any), courses, weeks };
}

const code = (error: any) => error.getResponse().code;

describe('chapter DTOs', () => {
  it('needs no calendar for a chapter course and accepts the organization change alone', async () => {
    const errors = async (cls: any, plain: object) => (await validate(plainToInstance(cls, plain))).map((e) => e.property).sort();
    assert.deepEqual(await errors(CreateCourseDto, { title: 'x', organization: 'CHAPTER' }), []);
    assert.deepEqual(await errors(CreateCourseDto, { title: 'x', organization: 'TOPIC', startDate: '2026-11-02', totalWeeks: 2 }), ['organization']);
    assert.deepEqual(await errors(UpdateCourseDto, { organization: 'CHAPTER' }), []);
    assert.deepEqual(await errors(ReorderWeeksDto, { weekIds: ['not-a-uuid'] }), ['weekIds']);
  });
});

describe('chapters', () => {
  it('creates a chapter course with one undated chapter and no current week', async () => {
    const { service } = store();
    const course = await service.create(OWNER, { title: 'Giải tích', organization: 'CHAPTER' });
    assert.equal(course.organization, 'CHAPTER');
    assert.deepEqual(course.weeks.map((w) => [w.index, w.title, w.startDate, w.endDate]), [[1, 'Chương 1', null, null]]);
    assert.equal(course.currentWeekId, null);
    assert.equal(course.currentWeekIndex, null);
  });

  it('adds, renames and reorders chapters', async () => {
    const { service } = store();
    const course = await service.create(OWNER, { title: 'Giải tích', organization: 'CHAPTER' });
    let next = await service.addWeek(OWNER, course.id, { title: ' Đạo hàm ' });
    next = await service.addWeek(OWNER, course.id, { title: 'Tích phân' });
    assert.deepEqual(next.weeks.map((w) => w.title), ['Chương 1', 'Đạo hàm', 'Tích phân']);
    assert.equal(next.totalWeeks, 3);
    next = await service.renameWeek(OWNER, next.weeks[0]!.id, { title: 'Giới hạn' });
    const [a, b, c] = next.weeks.map((w) => w.id);
    next = await service.reorderWeeks(OWNER, course.id, { weekIds: [c!, a!, b!] });
    assert.deepEqual(next.weeks.map((w) => [w.index, w.title]), [[1, 'Tích phân'], [2, 'Giới hạn'], [3, 'Đạo hàm']]);
    await assert.rejects(service.reorderWeeks(OWNER, course.id, { weekIds: [a!, b!] }), (e) => code(e) === 'WEEK_ORDER_INVALID');
  });

  it('stops at the chapter limit', async () => {
    const { service } = store();
    const course = await service.create(OWNER, { title: 'x', organization: 'CHAPTER' });
    for (let i = 0; i < 4; i++) await service.addWeek(OWNER, course.id, { title: `C${i}` });
    await assert.rejects(service.addWeek(OWNER, course.id, { title: 'thừa' }), (e) => code(e) === 'COURSE_WEEK_LIMIT_EXCEEDED');
  });

  it('deletes only an empty chapter, never the last one, and renumbers the rest', async () => {
    const full = store({ children: { capture: 2 } });
    const busy = await full.service.create(OWNER, { title: 'x', organization: 'CHAPTER' });
    const added = await full.service.addWeek(OWNER, busy.id, { title: 'Có ảnh' });
    await assert.rejects(full.service.deleteWeek(OWNER, added.weeks[1]!.id), (e) => code(e) === 'WEEK_NOT_EMPTY');

    const { service } = store();
    const course = await service.create(OWNER, { title: 'x', organization: 'CHAPTER' });
    await assert.rejects(service.deleteWeek(OWNER, course.weeks[0]!.id), (e) => code(e) === 'WEEK_LAST_CHAPTER');
    await service.addWeek(OWNER, course.id, { title: 'B' });
    const three = await service.addWeek(OWNER, course.id, { title: 'C' });
    const left = await service.deleteWeek(OWNER, three.weeks[1]!.id);
    assert.deepEqual(left.weeks.map((w) => [w.index, w.title]), [[1, 'Chương 1'], [2, 'C']]);
    assert.equal(left.totalWeeks, 2);
  });

  it('refuses chapter operations on a week course, and renames weeks of a FULL course', async () => {
    const { service } = store();
    const course = await service.create(OWNER, { title: 'x', startDate: '2026-11-02', totalWeeks: 2 });
    await assert.rejects(service.addWeek(OWNER, course.id, { title: 'y' }), (e) => code(e) === 'COURSE_ORGANIZATION_INVALID');
    await assert.rejects(service.deleteWeek(OWNER, course.weeks[0]!.id), (e) => code(e) === 'COURSE_ORGANIZATION_INVALID');
    const renamed = await service.renameWeek(OWNER, course.weeks[1]!.id, { title: 'Ôn thi' });
    assert.equal(renamed.weeks[1]!.title, 'Ôn thi');
    const notes = await service.create(OWNER, { title: 'z', mode: 'PHOTO_NOTES' });
    await assert.rejects(service.renameWeek(OWNER, notes.weeks[0]!.id, { title: 'n' }), (e) => code(e) === 'COURSE_MODE_UNSUPPORTED');
  });

  it('converts an existing week course to chapters and back while every group still has dates', async () => {
    const { service } = store();
    const course = await service.create(OWNER, { title: 'x', startDate: '2026-11-02', totalWeeks: 2 });
    const chapters = await service.update(OWNER, course.id, { organization: 'CHAPTER' });
    assert.equal(chapters.organization, 'CHAPTER');
    assert.deepEqual(chapters.weeks.map((w) => w.title), ['Tuần 1', 'Tuần 2']);
    assert.equal(chapters.currentWeekId, null);
    const back = await service.update(OWNER, course.id, { organization: 'WEEK' });
    assert.equal(back.organization, 'WEEK');
    await service.update(OWNER, course.id, { organization: 'CHAPTER' });
    await service.addWeek(OWNER, course.id, { title: 'Chương mới' });
    await assert.rejects(service.update(OWNER, course.id, { organization: 'WEEK' }), (e) => code(e) === 'COURSE_ORGANIZATION_INVALID');
  });
});

describe('course edit', () => {
  it('renames a course and changes or clears its code', async () => {
    const { service } = store();
    const course = await service.create(OWNER, { title: 'Học máy', code: 'IT3190', mode: 'TUTOR_FREE' });
    const renamed = await service.update(OWNER, course.id, { title: '  Học máy nâng cao ', code: ' IT4190 ' });
    assert.deepEqual([renamed.title, renamed.code], ['Học máy nâng cao', 'IT4190']);
    const cleared = await service.update(OWNER, course.id, { code: '  ' });
    assert.deepEqual([cleared.title, cleared.code], ['Học máy nâng cao', null]);
  });

  it('rejects an empty or too long title and a too long code', async () => {
    const errors = async (plain: object) => (await validate(plainToInstance(UpdateCourseDto, plain))).map((e) => e.property).sort();
    assert.deepEqual(await errors({ title: 'Môn mới', code: '' }), []);
    assert.deepEqual(await errors({ title: '   ' }), ['title']);
    assert.deepEqual(await errors({ title: 'x'.repeat(121), code: 'y'.repeat(31) }), ['code', 'title']);
  });
});
