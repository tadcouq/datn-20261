/** Privacy-safe input: the repository only projects due dates and counts. */
export interface DueBucket { nextReviewAt: string; count: number }
export interface ReviewWidgetSnapshot {
  schemaVersion: 1;
  generatedAt: string;
  validUntil: string;
  totalCount: number;
  nextDueAt: string | null;
  entries: { date: string; dueCount: number }[];
}
const HOUR = 60 * 60 * 1000;

/** 25 hourly entries cover 24 hours. Counts are exact at each entry's date. */
export function buildReviewWidgetSnapshot(buckets: DueBucket[], now = new Date()): ReviewWidgetSnapshot {
  const start = now.getTime();
  if (!Number.isFinite(start)) throw new Error('Invalid widget date');
  const dates = buckets.map((bucket) => {
    const date = Date.parse(bucket.nextReviewAt);
    if (!/Z$|[+-]\d{2}:\d{2}$/.test(bucket.nextReviewAt) || !Number.isFinite(date) ||
        !Number.isSafeInteger(bucket.count) || bucket.count <= 0) throw new Error('Invalid widget due bucket');
    return { date, count: bucket.count };
  }).sort((a, b) => a.date - b.date);
  const totalCount = dates.reduce((sum, bucket) => sum + bucket.count, 0);
  if (!Number.isSafeInteger(totalCount)) throw new Error('Invalid widget count');
  let cursor = 0;
  let dueCount = 0;
  const entries = Array.from({ length: 25 }, (_, hour) => {
    const date = start + hour * HOUR;
    while (cursor < dates.length && dates[cursor]!.date <= date) dueCount += dates[cursor++]!.count;
    return { date: new Date(date).toISOString(), dueCount };
  });
  const next = dates.find((bucket) => bucket.date > start);
  return {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    validUntil: new Date(start + 24 * HOUR).toISOString(),
    totalCount,
    nextDueAt: next ? new Date(next.date).toISOString() : null,
    entries
  };
}
