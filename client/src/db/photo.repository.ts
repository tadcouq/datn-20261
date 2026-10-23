import { refreshReviewWidget } from '../widgets/publish';
import { getReviewIntervals } from '../settings/review-settings';
import { getDatabase } from './database';
import { nextReview, type ReviewRating } from '../domain/review';
import { calculateCalibrationPercent, calculateSoftStreak, toLocalDate } from '../domain/progress';

export interface PhotoRecord {
  id: string;
  uri: string;
  width: number;
  height: number;
  subjectName: string;
  note: string | null;
  capturedAt: string;
  capturedLocalDate: string;
  deviceTimezone: string;
  reviewStep: number;
  nextReviewAt: string;
  lastReviewAt: string | null;
}

interface PhotoRow {
  id: string;
  uri: string;
  width: number;
  height: number;
  subject_name: string;
  note: string | null;
  captured_at: string;
  captured_local_date: string;
  device_timezone: string;
  review_step: number;
  next_review_at: string;
  last_review_at: string | null;
}

function mapPhoto(row: PhotoRow): PhotoRecord {
  return {
    id: row.id,
    uri: row.uri,
    width: row.width,
    height: row.height,
    subjectName: row.subject_name,
    note: row.note,
    capturedAt: row.captured_at,
    capturedLocalDate: row.captured_local_date,
    deviceTimezone: row.device_timezone,
    reviewStep: row.review_step,
    nextReviewAt: row.next_review_at,
    lastReviewAt: row.last_review_at
  };
}

export interface CreatePhotoInput {
  id: string;
  uri: string;
  width: number;
  height: number;
  subjectName: string;
  note?: string;
  capturedAt: string;
  capturedLocalDate: string;
  deviceTimezone: string;
  nextReviewAt: string;
}

export async function createPhoto(input: CreatePhotoInput): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO photos (
      id, uri, width, height, subject_name, note, captured_at,
      captured_local_date, device_timezone, next_review_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    input.id,
    input.uri,
    input.width,
    input.height,
    input.subjectName.trim() || 'Chưa phân loại',
    input.note?.trim() || null,
    input.capturedAt,
    input.capturedLocalDate,
    input.deviceTimezone,
    input.nextReviewAt,
    new Date().toISOString()
  );
  void refreshReviewWidget().catch(() => undefined);
}

export async function listPhotos(): Promise<PhotoRecord[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<PhotoRow>(
    'SELECT * FROM photos WHERE deleted_at IS NULL ORDER BY captured_at DESC'
  );
  return rows.map(mapPhoto);
}

export async function updatePhoto(input: {
  id: string;
  subjectName: string;
  note?: string;
}): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `UPDATE photos
     SET subject_name = ?, note = ?
     WHERE id = ? AND deleted_at IS NULL`,
    input.subjectName.trim() || 'Chưa phân loại',
    input.note?.trim() || null,
    input.id
  );
}

export async function deletePhotoRecord(id: string): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('DELETE FROM photos WHERE id = ?', id);
  void refreshReviewWidget().catch(() => undefined);
}

export async function listDuePhotos(
  now = new Date().toISOString(),
  limit = 10
): Promise<PhotoRecord[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<PhotoRow>(
    `SELECT * FROM photos
     WHERE deleted_at IS NULL AND next_review_at <= ?
     ORDER BY next_review_at ASC
     LIMIT ?`,
    now,
    limit
  );
  return rows.map(mapPhoto);
}

export async function recordReview(input: {
  id: string;
  photo: PhotoRecord;
  confidence: number;
  rating: ReviewRating;
}): Promise<void> {
  const database = await getDatabase();
  const reviewedAt = new Date();
  const result = nextReview(input.photo.reviewStep, input.rating, reviewedAt, await getReviewIntervals());

  await database.withTransactionAsync(async () => {
    await database.runAsync(
      `INSERT INTO review_logs (
        id, photo_id, confidence, rating, reviewed_at, previous_step, next_step
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      input.id,
      input.photo.id,
      input.confidence,
      input.rating,
      reviewedAt.toISOString(),
      input.photo.reviewStep,
      result.step
    );
    await database.runAsync(
      `UPDATE photos
       SET review_step = ?, next_review_at = ?, last_review_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
      result.step,
      result.nextReviewAt,
      reviewedAt.toISOString(),
      input.photo.id
    );
  });
  void refreshReviewWidget().catch(() => undefined);
}

export interface ProgressDay {
  localDate: string;
  captureCount: number;
  processed: boolean;
}

export interface ProgressSnapshot {
  days: ProgressDay[];
  dueCount: number;
  weeklyReviewCount: number;
  weeklyRecallPercent: number | null;
  weeklyCalibrationPercent: number | null;
  softStreakDays: number;
}

interface ProgressPhotoRow {
  captured_local_date: string;
  capture_count: number;
  processed: number;
}

interface ProgressReviewRow {
  confidence: number;
  rating: ReviewRating;
  reviewed_at: string;
}

export async function getProgressSnapshot(now = new Date()): Promise<ProgressSnapshot> {
  const database = await getDatabase();
  const rangeStart = new Date(now);
  rangeStart.setHours(0, 0, 0, 0);
  rangeStart.setDate(rangeStart.getDate() - 62);
  const weekStart = new Date(now);
  weekStart.setHours(0, 0, 0, 0);
  const mondayOffset = (weekStart.getDay() + 6) % 7;
  weekStart.setDate(weekStart.getDate() - mondayOffset);

  const [photoRows, reviewRows, dueRow] = await Promise.all([
    database.getAllAsync<ProgressPhotoRow>(
      `SELECT captured_local_date,
              COUNT(*) AS capture_count,
              MAX(CASE WHEN last_review_at IS NOT NULL OR length(trim(COALESCE(note, ''))) >= 10
                       THEN 1 ELSE 0 END) AS processed
       FROM photos
       WHERE deleted_at IS NULL AND captured_local_date >= ?
       GROUP BY captured_local_date`,
      toLocalDate(rangeStart)
    ),
    database.getAllAsync<ProgressReviewRow>(
      `SELECT confidence, rating, reviewed_at
       FROM review_logs
       WHERE reviewed_at >= ?
       ORDER BY reviewed_at ASC`,
      rangeStart.toISOString()
    ),
    database.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) AS count FROM photos WHERE deleted_at IS NULL AND next_review_at <= ?',
      now.toISOString()
    )
  ]);

  const weeklyReviews = reviewRows.filter((row) => new Date(row.reviewed_at) >= weekStart);
  const remembered = weeklyReviews.filter((row) => row.rating === 'remembered').length;
  const activityDates = new Set(photoRows.map((row) => row.captured_local_date));
  for (const row of reviewRows) activityDates.add(toLocalDate(new Date(row.reviewed_at)));

  return {
    days: photoRows.map((row) => ({
      localDate: row.captured_local_date,
      captureCount: row.capture_count,
      processed: row.processed === 1
    })),
    dueCount: dueRow?.count ?? 0,
    weeklyReviewCount: weeklyReviews.length,
    weeklyRecallPercent: weeklyReviews.length ? Math.round((remembered / weeklyReviews.length) * 100) : null,
    weeklyCalibrationPercent: calculateCalibrationPercent(weeklyReviews),
    softStreakDays: calculateSoftStreak(activityDates, now)
  };
}
