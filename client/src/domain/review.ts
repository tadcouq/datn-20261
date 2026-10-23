import { addReviewDays } from './time';
export type ReviewRating = 'remembered' | 'blurred' | 'forgot';

export const REVIEW_INTERVAL_DAYS = [1, 3, 7, 14] as const;

export function nextReview(
  currentStep: number,
  rating: ReviewRating,
  now = new Date(),
  intervals: readonly number[] = REVIEW_INTERVAL_DAYS
): { step: number; nextReviewAt: string } {
  const lastStep = intervals.length - 1;
  const step = rating === 'forgot'
    ? 0
    : rating === 'blurred'
      ? Math.max(0, Math.min(currentStep, lastStep))
      : Math.min(currentStep + 1, lastStep);
  const interval = rating === 'blurred' ? intervals[0]! : (intervals[step] ?? 1);
  const due = addReviewDays(now, interval);
  return { step, nextReviewAt: due.toISOString() };
}

export function parseReviewIntervals(value: string): number[] {
  const parts = value.split(',').map((part) => part.trim());
  const values = parts.map(Number);
  if (values.length !== 4 || parts.some((part) => !/^\d+$/.test(part)) ||
      values.some((day, index) => day < 1 || day > 365 || (index > 0 && day <= values[index - 1]!))) {
    throw new Error('Nhập 4 số ngày tăng dần từ 1 đến 365, ví dụ 1, 3, 7, 14.');
  }
  return values;
}
