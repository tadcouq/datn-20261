import type { CourseDetail, CourseMode, CourseOrganization, CourseSummary, CourseWeek } from '../api/courses';
import type { DeckSummary } from '../api/decks';
import { getDatabase } from './database';

interface CourseRow { id: string; name: string; code: string | null; mode: CourseMode; organization: CourseOrganization; shared_with_server: number; created_at: string; updated_at: string }
interface WeekRow { id: string; course_id: string; title: string; position: number; starts_at: string | null; ends_at: string | null }
interface DeckRow { id: string; course_id: string; week_id: string; title: string; original_filename: string; mime_type: string; status: DeckSummary['status']; slide_count: number; created_at: string; updated_at: string }

const mapWeek = (row: WeekRow): CourseWeek => ({
  id: row.id, index: row.position, title: row.title, startDate: row.starts_at, endDate: row.ends_at
});

const mapCourse = (row: CourseRow, weeks: CourseWeek[] = []): CourseSummary => ({
  id: row.id,
  title: row.name,
  code: row.code,
  startDate: weeks[0]?.startDate ?? row.created_at.slice(0, 10),
  totalWeeks: weeks.length,
  mode: row.mode,
  organization: row.organization,
  sharedWithServer: row.shared_with_server === 1,
  currentWeekId: null,
  currentWeekIndex: row.organization === 'CHAPTER' ? null : weeks[0]?.index ?? 1,
  weeks,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

const mapDeck = (row: DeckRow): DeckSummary => ({
  id: row.id,
  weekId: row.week_id,
  fileName: row.original_filename,
  mimeType: row.mime_type,
  byteSize: 0,
  status: row.status,
  pageCount: row.slide_count || null,
  slideCount: row.slide_count,
  error: null,
  jobId: null,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

export async function replaceCourseCache(courses: readonly CourseSummary[]): Promise<void> {
  const database = await getDatabase();
  await database.withTransactionAsync(async () => {
    const ids = courses.map((course) => course.id);
    if (ids.length === 0) await database.runAsync('DELETE FROM course_cache');
    else await database.runAsync(`DELETE FROM course_cache WHERE id NOT IN (${ids.map(() => '?').join(',')})`, ...ids);
    for (const course of courses) await cacheCourse(database, course);
  });
}

export async function upsertCourseCache(course: CourseSummary): Promise<void> {
  await cacheCourse(await getDatabase(), course);
}

export async function cacheCourseDetail(course: CourseDetail): Promise<void> {
  const database = await getDatabase();
  await database.withTransactionAsync(async () => {
    await cacheCourse(database, course);
    await database.runAsync('DELETE FROM course_week_cache WHERE course_id = ?', course.id);
    for (const week of course.weeks) {
      await database.runAsync(
        `INSERT INTO course_week_cache(id, course_id, title, position, starts_at, ends_at, cached_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        week.id, course.id, week.title, week.index, week.startDate, week.endDate, new Date().toISOString()
      );
    }
  });
}

async function cacheCourse(database: Awaited<ReturnType<typeof getDatabase>>, course: CourseSummary): Promise<void> {
  await database.runAsync(
    `INSERT INTO course_cache(id, name, code, mode, organization, shared_with_server, created_at, updated_at, cached_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, code=excluded.code, mode=excluded.mode, organization=excluded.organization, shared_with_server=excluded.shared_with_server, created_at=excluded.created_at, updated_at=excluded.updated_at, cached_at=excluded.cached_at`,
    // A server from before course modes (or chapters) sends none; its courses behave as FULL, by weeks.
    course.id, course.title, course.code, course.mode ?? 'FULL', course.organization ?? 'WEEK', course.sharedWithServer ? 1 : 0, course.createdAt, course.updatedAt, new Date().toISOString()
  );
}

/** Drops a deleted course and its weeks and decks from the offline cache. */
export async function removeCachedCourse(courseId: string): Promise<void> {
  const database = await getDatabase();
  await database.withTransactionAsync(async () => {
    await database.runAsync('DELETE FROM deck_cache WHERE course_id = ?', courseId);
    await database.runAsync('DELETE FROM course_week_cache WHERE course_id = ?', courseId);
    await database.runAsync('DELETE FROM course_cache WHERE id = ?', courseId);
  });
}

export async function listCachedCourses(): Promise<CourseSummary[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<CourseRow>('SELECT * FROM course_cache ORDER BY updated_at DESC, name ASC');
  return rows.map((row) => mapCourse(row));
}

export async function getCachedCourse(courseId: string): Promise<CourseDetail | null> {
  const database = await getDatabase();
  const [course, weeks] = await Promise.all([
    database.getFirstAsync<CourseRow>('SELECT * FROM course_cache WHERE id = ?', courseId),
    database.getAllAsync<WeekRow>('SELECT * FROM course_week_cache WHERE course_id = ? ORDER BY position ASC', courseId)
  ]);
  return course ? mapCourse(course, weeks.map(mapWeek)) : null;
}

export async function replaceDeckCache(courseId: string, weekId: string, decks: readonly DeckSummary[]): Promise<void> {
  const database = await getDatabase();
  await database.withTransactionAsync(async () => {
    await database.runAsync('DELETE FROM deck_cache WHERE course_id = ? AND week_id = ?', courseId, weekId);
    for (const deck of decks) {
      await database.runAsync(
        `INSERT INTO deck_cache(id, course_id, week_id, title, original_filename, mime_type, status, slide_count, created_at, updated_at, cached_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        deck.id, courseId, deck.weekId, deck.fileName, deck.fileName, deck.mimeType, deck.status,
        deck.slideCount ?? deck.pageCount ?? 0, deck.createdAt, deck.updatedAt, new Date().toISOString()
      );
    }
  });
}

export async function listCachedDecks(courseId: string, weekId: string): Promise<DeckSummary[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<DeckRow>('SELECT * FROM deck_cache WHERE course_id = ? AND week_id = ? ORDER BY created_at DESC', courseId, weekId);
  return rows.map(mapDeck);
}
