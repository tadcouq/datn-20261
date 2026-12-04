import type { ReviewRating } from './review';

export function calculateCalibrationPercent(
  reviews: Array<{ confidence: number; rating: ReviewRating }>
): number | null {
  if (!reviews.length) return null;
  const scores = reviews.map((review) => {
    const confidence = (review.confidence - 1) / 4;
    const outcome = review.rating === 'remembered' ? 1 : review.rating === 'blurred' ? 0.5 : 0;
    return 1 - Math.abs(confidence - outcome);
  });
  return Math.round((scores.reduce((sum, value) => sum + value, 0) / scores.length) * 100);
}

export function calculateSoftStreak(activityDates: Set<string>, now: Date): number {
  const cursor = new Date(now);
  cursor.setHours(12, 0, 0, 0);
  if (!activityDates.has(toLocalDate(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  let restUsed = false;
  for (let checked = 0; checked < 366; checked += 1) {
    if (activityDates.has(toLocalDate(cursor))) streak += 1;
    else if (!restUsed && streak > 0) restUsed = true;
    else break;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function toLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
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

export interface ProgressReview {
  confidence: number;
  rating: ReviewRating;
  reviewedAt: string;
}

/** Photo v1 and Card reviews counted together; a day with a card review is a done day on the calendar. */
export function summarizeProgress(input: {
  photoDays: ProgressDay[];
  photoReviews: ProgressReview[];
  cardReviews: ProgressReview[];
  /** Device-local days with a slide capture (new flow). */
  captureDates?: string[];
  dueCount: number;
}, now: Date): ProgressSnapshot {
  const weekStart = new Date(now);
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));

  const reviews = [...input.photoReviews, ...input.cardReviews];
  const weekly = reviews.filter((review) => new Date(review.reviewedAt) >= weekStart);
  const remembered = weekly.filter((review) => review.rating === 'remembered').length;

  const days = new Map(input.photoDays.map((day) => [day.localDate, { ...day }]));
  for (const review of input.cardReviews) {
    const localDate = toLocalDate(new Date(review.reviewedAt));
    const day = days.get(localDate) ?? { localDate, captureCount: 0, processed: false };
    day.processed = true;
    days.set(localDate, day);
  }
  const activityDates = new Set(input.photoDays.map((day) => day.localDate));
  for (const review of reviews) activityDates.add(toLocalDate(new Date(review.reviewedAt)));
  for (const localDate of input.captureDates ?? []) activityDates.add(localDate);

  return {
    days: [...days.values()],
    dueCount: input.dueCount,
    weeklyReviewCount: weekly.length,
    weeklyRecallPercent: weekly.length ? Math.round((remembered / weekly.length) * 100) : null,
    weeklyCalibrationPercent: calculateCalibrationPercent(weekly),
    softStreakDays: calculateSoftStreak(activityDates, now)
  };
}
