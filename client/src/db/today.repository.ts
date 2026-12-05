import { toLocalDate } from '../domain/progress';
import { studyDaysFromTimestamps, type StudyDayCount, type TodayCounts } from '../domain/today';

type LocalCounts = Omit<TodayCounts, 'draftCards' | 'activeTutor'>;

/** The slice of expo-sqlite this file uses, so the queries run against node:sqlite in tests. */
export interface TodayDatabase {
  getAllAsync<T>(source: string, ...params: unknown[]): Promise<T[]>;
  getFirstAsync<T>(source: string, ...params: unknown[]): Promise<T | null>;
}

export async function getLocalTodayCounts(database: TodayDatabase, now: Date): Promise<LocalCounts> {
  const [row, fullCourse] = await Promise.all([
    database.getFirstAsync<{ due: number; pending: number; courses: number; decks: number; captures: number; reviews: number }>(
      `SELECT
         (SELECT COUNT(*) FROM card_cache WHERE next_review_at <= ?) AS due,
         (SELECT COUNT(*) FROM capture_jobs WHERE match_status IN ('PENDING', 'SUGGESTED')) AS pending,
         (SELECT COUNT(*) FROM course_cache) AS courses,
         -- deck_cache only fills per opened week, so cards made from a slide also prove slides exist.
         (SELECT COUNT(*) FROM deck_cache) + (SELECT COUNT(*) FROM deck_upload_jobs)
           + (SELECT COUNT(*) FROM card_cache WHERE slide_id IS NOT NULL) AS decks,
         (SELECT COUNT(*) FROM capture_jobs) + (SELECT COUNT(*) FROM photos WHERE deleted_at IS NULL) AS captures,
         (SELECT COUNT(*) FROM card_review_log) + (SELECT COUNT(*) FROM review_logs) AS reviews`,
      now.toISOString()
    ),
    // shortcut: deck_cache only fills once a week of the course is opened, so a course with slides but no slide-made cards may still be flagged; upgrade when the API counts decks per course.
    database.getFirstAsync<{ id: string; title: string }>(
      `SELECT c.id, c.name AS title FROM course_cache c
       WHERE c.mode = 'FULL'
         AND NOT EXISTS (SELECT 1 FROM deck_cache d WHERE d.course_id = c.id)
         AND NOT EXISTS (SELECT 1 FROM deck_upload_jobs u WHERE u.course_id = c.id)
         AND NOT EXISTS (SELECT 1 FROM card_cache k WHERE k.course_id = c.id AND k.slide_id IS NOT NULL)
       ORDER BY c.name LIMIT 1`
    )
  ]);
  return {
    dueCards: row?.due ?? 0,
    pendingCaptures: row?.pending ?? 0,
    fullCourseWithoutDeck: fullCourse ? { id: fullCourse.id, title: fullCourse.title } : null,
    courseCount: row?.courses ?? 0,
    deckCount: row?.decks ?? 0,
    captureCount: row?.captures ?? 0,
    reviewCount: row?.reviews ?? 0
  };
}

/** Study days between two device-local dates (inclusive), from Card and v1 reviews and all captures. */
export async function getStudyDays(database: TodayDatabase, fromLocalDate: string, toLocalDateInclusive: string): Promise<StudyDayCount[]> {
  // Widen the instant range by a day each side; days are then filtered on the device-local date.
  const from = new Date(`${fromLocalDate}T00:00:00`);
  from.setDate(from.getDate() - 1);
  const to = new Date(`${toLocalDateInclusive}T00:00:00`);
  to.setDate(to.getDate() + 2);
  const [fromIso, toIso] = [from.toISOString(), to.toISOString()];
  const [reviews, photos, captures] = await Promise.all([
    database.getAllAsync<{ at: string }>(
      `SELECT reviewed_at AS at FROM card_review_log WHERE reviewed_at >= ? AND reviewed_at < ?
       UNION ALL SELECT reviewed_at FROM review_logs WHERE reviewed_at >= ? AND reviewed_at < ?`,
      fromIso, toIso, fromIso, toIso
    ),
    database.getAllAsync<{ day: string }>(
      'SELECT captured_local_date AS day FROM photos WHERE deleted_at IS NULL AND captured_local_date BETWEEN ? AND ?',
      fromLocalDate, toLocalDateInclusive
    ),
    database.getAllAsync<{ at: string }>('SELECT taken_at AS at FROM capture_jobs WHERE taken_at >= ? AND taken_at < ?', fromIso, toIso)
  ]);
  return studyDaysFromTimestamps(
    reviews.map((row) => row.at),
    [...photos.map((row) => row.day), ...captures.map((row) => toLocalDate(new Date(row.at)))]
  ).filter((day) => day.localDate >= fromLocalDate && day.localDate <= toLocalDateInclusive);
}
