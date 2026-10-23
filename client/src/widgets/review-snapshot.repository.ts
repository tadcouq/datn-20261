import { getDatabase } from '../db/database';
import { buildReviewWidgetSnapshot } from './review-snapshot';

// Never fetch image bytes, subjects, notes, IDs or account data for a widget.
export async function readReviewWidgetSnapshot(now = new Date()) {
  const database = await getDatabase();
  const rows = await database.getAllAsync<{ next_review_at: string; count: number }>(
    `SELECT next_review_at, COUNT(*) AS count FROM photos
     WHERE deleted_at IS NULL GROUP BY next_review_at`
  );
  return buildReviewWidgetSnapshot(rows.map((row) => ({ nextReviewAt: row.next_review_at, count: row.count })), now);
}
