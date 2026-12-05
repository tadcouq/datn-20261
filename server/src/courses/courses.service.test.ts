import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { todayDateOnly } from './course-week';
import { CreateCourseDto, UpdateCourseDto } from './courses.dto';
import { CoursesService } from './courses.service';

function harness() {
  const created: any[] = [];
  const prisma: any = {
    course: {
      create: async ({ data }: any) => {
        created.push(data);
        const now = new Date();
        const weeks = data.weeks.create.map((week: any, i: number) => ({ id: `week-${i + 1}`, ...week }));
        return { id: 'course-1', ...data, weeks, createdAt: now, updatedAt: now };
      }
    }
  };
  const config = { get: () => 52 } as any;
  return { service: new CoursesService(prisma, config), created };
}

describe('CreateCourseDto', () => {
  const errors = async (plain: object) =>
    (await validate(plainToInstance(CreateCourseDto, plain))).map((error) => error.property).sort();

  it('requires the week calendar only for FULL courses', async () => {
    assert.deepEqual(await errors({ title: 'x' }), ['startDate', 'totalWeeks']);
    assert.deepEqual(await errors({ title: 'x', mode: 'FULL', startDate: '2026-11-02', totalWeeks: 0 }), ['totalWeeks']);
    assert.deepEqual(await errors({ title: 'x', mode: 'TUTOR_FREE' }), []);
    assert.deepEqual(await errors({ title: 'x', mode: 'PHOTO_NOTES', totalWeeks: 'abc' }), []);
    assert.deepEqual(await errors({ title: 'x', mode: 'GROUP' }), ['mode']);
  });
});

describe('CoursesService.create', () => {
  it('builds every week of a FULL course, the default mode', async () => {
    const { service, created } = harness();
    const course = await service.create('owner', { title: ' Học máy ', startDate: '2026-11-02', totalWeeks: 3 });
    assert.equal(created[0].mode, 'FULL');
    assert.equal(course.mode, 'FULL');
    assert.deepEqual(course.weeks.map((week) => week.title), ['Tuần 1', 'Tuần 2', 'Tuần 3']);
    assert.equal(course.totalWeeks, 3);
  });

  it('gives TUTOR_FREE and PHOTO_NOTES one hidden week and ignores totalWeeks', async () => {
    for (const mode of ['TUTOR_FREE', 'PHOTO_NOTES'] as const) {
      const { service, created } = harness();
      const course = await service.create('owner', { title: 'Tiếng Nhật', mode, totalWeeks: 15 });
      assert.equal(created[0].mode, mode);
      assert.equal(course.totalWeeks, 1);
      assert.deepEqual(course.weeks.map((week) => [week.index, week.title]), [[1, 'Chung']]);
      assert.equal(course.currentWeekId, 'week-1');
      // No start date given: today on the course calendar.
      assert.equal(created[0].startDate.getTime(), todayDateOnly().getTime());
    }
  });

  it('still checks an explicit start date of a non-FULL course', async () => {
    await assert.rejects(
      harness().service.create('owner', { title: 'x', mode: 'PHOTO_NOTES', startDate: '2026-02-31' }),
      (error: any) => error.getResponse().code === 'COURSE_START_DATE_INVALID'
    );
  });
});

describe('Course exam date', () => {
  const errors = async (plain: object) =>
    (await validate(plainToInstance(UpdateCourseDto, plain))).map((error) => error.property).sort();

  it('takes a calendar date or null to clear it', async () => {
    assert.deepEqual(await errors({ examDate: '2026-12-20' }), []);
    assert.deepEqual(await errors({ examDate: null }), []);
    assert.deepEqual(await errors({ examDate: '20/12/2026' }), ['examDate']);
    assert.deepEqual(await errors({ examDate: '2026-12-20T10:00:00Z' }), ['examDate']);
  });

  it('stores it as a date and returns it with the course', async () => {
    const updates: any[] = [];
    const now = new Date();
    const row = { id: 'course-1', title: 'ML', code: null, startDate: now, totalWeeks: 1, mode: 'FULL', organization: 'WEEK',
      sharedWithServer: false, examDate: null as Date | null, createdAt: now, updatedAt: now, weeks: [] };
    const prisma: any = { course: {
      findFirst: async () => row,
      update: async ({ data }: any) => { updates.push(data); return { ...row, ...data }; }
    } };
    const service = new CoursesService(prisma, { get: () => 52 } as any);
    const set = await service.update('owner', 'course-1', { examDate: '2026-12-20' });
    assert.equal(updates[0].examDate.toISOString(), '2026-12-20T00:00:00.000Z');
    assert.equal(set.examDate, '2026-12-20');
    const cleared = await service.update('owner', 'course-1', { examDate: null });
    assert.equal(updates[1].examDate, null);
    assert.equal(cleared.examDate, null);
    await service.update('owner', 'course-1', { title: 'ML 2' });
    assert.equal('examDate' in updates[2], false);
  });
});
