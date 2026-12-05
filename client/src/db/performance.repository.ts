import type { PerfReview } from '../domain/performance';
import type { TodayDatabase } from './today.repository';

export async function getPerformanceCards(database: TodayDatabase, courseId?: string): Promise<Array<{ reviewStep: number; courseId: string; courseTitle: string; courseExamDate: string | null }>> {
  const rows = await database.getAllAsync<{ review_step: number; course_id: string; course_title: string; course_exam_date: string | null }>(
    `SELECT review_step, course_id, course_title, course_exam_date FROM card_cache${courseId ? ' WHERE course_id = ?' : ''} ORDER BY course_title, id`,
    ...(courseId ? [courseId] : [])
  );
  return rows.map((row) => ({ reviewStep: row.review_step, courseId: row.course_id, courseTitle: row.course_title, courseExamDate: row.course_exam_date }));
}

/** Reviews made on this device since `sinceIso`; a card that left the cache keeps its review with no front or course. */
export async function getPerformanceReviews(database: TodayDatabase, sinceIso: string, courseId?: string): Promise<PerfReview[]> {
  const rows = await database.getAllAsync<{ card_id: string; reviewed_at: string; grade: PerfReview['grade']; confidence: number; front: string | null; course_title: string | null }>(
    `SELECT l.card_id, l.reviewed_at, l.grade, l.confidence, c.front, c.course_title
     FROM card_review_log l LEFT JOIN card_cache c ON c.id = l.card_id
     WHERE l.reviewed_at >= ?${courseId ? ' AND c.course_id = ?' : ''}
     ORDER BY l.reviewed_at`,
    ...(courseId ? [sinceIso, courseId] : [sinceIso])
  );
  return rows.map((row) => ({ cardId: row.card_id, reviewedAt: row.reviewed_at, grade: row.grade, confidence: row.confidence, front: row.front ?? '', courseTitle: row.course_title ?? '' }));
}
