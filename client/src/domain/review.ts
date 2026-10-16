export type ReviewRating = 'remembered' | 'blurred' | 'forgot';

export const REVIEW_INTERVAL_DAYS = [1, 3, 7, 14] as const;

export function nextReview(
  currentStep: number,
  rating: ReviewRating,
  now = new Date()
): { step: number; nextReviewAt: string } {
  const lastStep = REVIEW_INTERVAL_DAYS.length - 1;
  const step = rating === 'forgot'
    ? 0
    : rating === 'blurred'
      ? Math.max(0, Math.min(currentStep, lastStep))
      : Math.min(currentStep + 1, lastStep);
  const interval = rating === 'blurred' ? 1 : (REVIEW_INTERVAL_DAYS[step] ?? 1);
  const due = new Date(now);
  due.setUTCDate(due.getUTCDate() + interval);
  return { step, nextReviewAt: due.toISOString() };
}
