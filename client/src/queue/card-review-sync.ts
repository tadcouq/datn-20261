import { listAllCards } from '../api/cards';
import { getSession } from '../auth/session';
import { syncReviews } from '../api/reviews';
import { getDatabase } from '../db/database';
import { refreshReviewWidget } from '../widgets/publish';
import { buildCardCache, reviewCard, type CachedCard, type CardReviewEvent } from '../domain/card-review';
import type { ReviewRating } from '../domain/review';
import { withServerOperation } from '../settings/server-runtime';
import { getReviewIntervals } from '../settings/review-settings';
import { classifyDeckUploadError, deckUploadRetryAt } from './deck-upload-policy';
import { singleFlight } from './single-flight';

const BATCH_SIZE = 100;

interface CardRow {
  id: string;
  week_id: string;
  slide_id: string | null;
  course_id: string;
  course_exam_date: string | null;
  course_title: string;
  week_title: string;
  front: string;
  back: string;
  source_quote: string;
  review_step: number;
  next_review_at: string;
}

interface OutboxRow {
  device_event_id: string;
  card_id: string;
  reviewed_at: string;
  confidence: number;
  grade: ReviewRating;
  step_before: number;
  step_after: number;
  next_review_at: string;
  attempt_count: number;
}

const mapCard = (row: CardRow): CachedCard => ({
  id: row.id,
  weekId: row.week_id,
  slideId: row.slide_id,
  courseId: row.course_id,
  courseExamDate: row.course_exam_date,
  courseTitle: row.course_title,
  weekTitle: row.week_title,
  front: row.front,
  back: row.back,
  sourceQuote: row.source_quote,
  reviewStep: row.review_step,
  nextReviewAt: row.next_review_at
});

const toEvent = (row: OutboxRow): CardReviewEvent => ({
  cardId: row.card_id,
  deviceEventId: row.device_event_id,
  reviewedAt: row.reviewed_at,
  confidence: row.confidence,
  grade: row.grade,
  stepBefore: row.step_before,
  stepAfter: row.step_after,
  nextReviewAt: row.next_review_at
});

/** Due cards, earliest first; `courseId` narrows them to one course (Đợt 15). */
export async function listDueCachedCards(now = new Date().toISOString(), limit = 50, courseId?: string): Promise<CachedCard[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<CardRow>(
    `SELECT * FROM card_cache WHERE next_review_at <= ?${courseId ? ' AND course_id = ?' : ''} ORDER BY next_review_at ASC, id ASC LIMIT ?`,
    ...(courseId ? [now, courseId, limit] : [now, limit])
  );
  return rows.map(mapCard);
}

/** Every cached card, or those of one course: for the course list, the exam summary and reviewing ahead. */
export async function listCachedCards(courseId?: string): Promise<CachedCard[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<CardRow>(
    `SELECT * FROM card_cache${courseId ? ' WHERE course_id = ?' : ''} ORDER BY next_review_at ASC, id ASC`,
    ...(courseId ? [courseId] : [])
  );
  return rows.map(mapCard);
}

/** Earliest scheduled card review, for the reminder. */
export async function nextCachedCardReviewAt(): Promise<string | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ next_review_at: string }>(
    'SELECT next_review_at FROM card_cache ORDER BY next_review_at ASC LIMIT 1'
  );
  return row?.next_review_at ?? null;
}

/** Saves the review on the device first (works offline); the outbox is pushed later. */
export async function recordCardReview(input: {
  card: CachedCard;
  confidence: number;
  rating: ReviewRating;
  deviceEventId: string;
}): Promise<void> {
  const database = await getDatabase();
  const now = new Date();
  const { event, schedule } = reviewCard(input.card, input.rating, input.confidence, input.deviceEventId, now, await getReviewIntervals());
  await database.withTransactionAsync(async () => {
    await database.runAsync(
      `INSERT INTO card_review_outbox (
        device_event_id, card_id, reviewed_at, confidence, grade, step_before, step_after, next_review_at, next_attempt_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      event.deviceEventId, event.cardId, event.reviewedAt, event.confidence, event.grade,
      event.stepBefore, event.stepAfter, event.nextReviewAt, event.reviewedAt
    );
    await database.runAsync(
      'UPDATE card_cache SET review_step = ?, next_review_at = ? WHERE id = ?',
      schedule.reviewStep, schedule.nextReviewAt, event.cardId
    );
    // Kept after the outbox is pushed: the Progress tab reads it.
    await database.runAsync(
      'INSERT INTO card_review_log (device_event_id, card_id, reviewed_at, confidence, grade) VALUES (?, ?, ?, ?, ?)',
      event.deviceEventId, event.cardId, event.reviewedAt, event.confidence, event.grade
    );
  });
  void refreshReviewWidget().catch(() => undefined);
}

/** Dev only: makes every cached card due now, so the review flow can be tested without waiting a day. */
export async function makeCachedCardsDue(): Promise<number> {
  const database = await getDatabase();
  const result = await database.runAsync('UPDATE card_cache SET next_review_at = ?', new Date().toISOString());
  return result.changes;
}

export interface CardReviewSyncResult {
  pushed: number;
  dropped: number;
  pending: number;
  refreshed: boolean;
}

const flight = singleFlight(() => withServerOperation(pushAndRefresh));

/** Pushes the review outbox, then refreshes the ACCEPTED card cache. Overlapping calls share one run. */
export function syncCardReviews(): Promise<CardReviewSyncResult> {
  return flight.run();
}

export function waitForCardReviewSyncIdle(): Promise<void> {
  return flight.idle();
}

async function pushAndRefresh(): Promise<CardReviewSyncResult> {
  const database = await getDatabase();
  // Called on every app foreground; signed out there is nothing to sync and nothing to refresh.
  if (!(await getSession())) return { pushed: 0, dropped: 0, pending: 0, refreshed: false };
  let pushed = 0;
  let dropped = 0;
  let authFailed = false;

  for (;;) {
    const rows = await database.getAllAsync<OutboxRow>(
      'SELECT * FROM card_review_outbox WHERE next_attempt_at <= ? ORDER BY reviewed_at ASC LIMIT ?',
      new Date().toISOString(), BATCH_SIZE
    );
    if (rows.length === 0) break;
    const ids = rows.map((row) => row.device_event_id);
    const placeholders = ids.map(() => '?').join(',');
    try {
      await syncReviews(rows.map(toEvent));
      await database.runAsync(`DELETE FROM card_review_outbox WHERE device_event_id IN (${placeholders})`, ...ids);
      pushed += rows.length;
    } catch (error) {
      const disposition = classifyDeckUploadError(error);
      if (disposition === 'auth') { authFailed = true; break; }
      if (disposition === 'blocked') {
        // The server will never accept this batch (validation); keeping it would block every later review.
        await database.runAsync(`DELETE FROM card_review_outbox WHERE device_event_id IN (${placeholders})`, ...ids);
        dropped += rows.length;
        continue;
      }
      const message = error instanceof Error ? error.message : String(error);
      for (const row of rows) {
        await database.runAsync(
          'UPDATE card_review_outbox SET attempt_count = ?, next_attempt_at = ?, last_error = ? WHERE device_event_id = ?',
          row.attempt_count + 1, deckUploadRetryAt(row.attempt_count + 1), message.slice(0, 500), row.device_event_id
        );
      }
      break;
    }
  }

  const refreshed = authFailed ? false : await refreshCardCache().then(() => true, () => false);
  // The cache sets the widget's due counts (new, edited or dropped cards).
  if (refreshed) void refreshReviewWidget().catch(() => undefined);
  const pending = await database.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM card_review_outbox');
  return { pushed, dropped, pending: pending?.n ?? 0, refreshed };
}

async function refreshCardCache(): Promise<void> {
  // Fails before the transaction when any page fails, so the old cache stays.
  const serverCards = await listAllCards('ACCEPTED');
  const database = await getDatabase();
  await database.withTransactionAsync(async () => {
    const local = (await database.getAllAsync<CardRow>('SELECT * FROM card_cache')).map(mapCard);
    const unsynced = new Set((await database.getAllAsync<{ card_id: string }>(
      'SELECT DISTINCT card_id FROM card_review_outbox'
    )).map((row) => row.card_id));
    const rows = buildCardCache(serverCards, local, unsynced);
    const cachedAt = new Date().toISOString();
    await database.runAsync('DELETE FROM card_cache');
    for (const card of rows) {
      await database.runAsync(
        `INSERT INTO card_cache (id, week_id, slide_id, course_id, course_exam_date, course_title, week_title, front, back, source_quote, review_step, next_review_at, cached_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        card.id, card.weekId, card.slideId, card.courseId, card.courseExamDate, card.courseTitle, card.weekTitle, card.front, card.back, card.sourceQuote,
        card.reviewStep, card.nextReviewAt, cachedAt
      );
    }
  });
}
