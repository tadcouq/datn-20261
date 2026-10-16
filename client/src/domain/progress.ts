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
