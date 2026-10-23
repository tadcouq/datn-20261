import { getSetting, setSetting } from '../db/settings.repository';
import { parseReviewIntervals } from '../domain/review';
export async function getReviewIntervals(): Promise<number[]> {
  const value = await getSetting('reviewIntervals');
  try { return parseReviewIntervals(value ?? '1,3,7,14'); } catch { return [1, 3, 7, 14]; }
}
export async function saveReviewIntervals(value: string): Promise<void> {
  await setSetting('reviewIntervals', parseReviewIntervals(value).join(','));
}
