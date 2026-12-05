import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { getPerformanceCards, getPerformanceReviews } from './performance.repository';
import type { TodayDatabase } from './today.repository';

// Column names copied from the real schema (user-scoped-data.ts); only the columns the queries read.
function openDatabase(): { sql: DatabaseSync; database: TodayDatabase } {
  const sql = new DatabaseSync(':memory:');
  sql.exec(`
    CREATE TABLE card_cache (id TEXT PRIMARY KEY, course_id TEXT NOT NULL DEFAULT '', course_title TEXT NOT NULL, course_exam_date TEXT, front TEXT NOT NULL, review_step INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE card_review_log (device_event_id TEXT PRIMARY KEY, card_id TEXT NOT NULL, reviewed_at TEXT NOT NULL, confidence INTEGER NOT NULL, grade TEXT NOT NULL);
    INSERT INTO card_cache VALUES ('c1', 'math', 'Toán', '2026-12-20', 'Đạo hàm?', 2), ('c2', 'phys', 'Lý', NULL, 'Định luật Ohm?', 0);
    INSERT INTO card_review_log VALUES
      ('e1', 'c1', '2026-12-01T02:00:00.000Z', 4, 'remembered'),
      ('e2', 'c2', '2026-12-02T02:00:00.000Z', 2, 'forgot'),
      ('e3', 'gone', '2026-12-03T02:00:00.000Z', 3, 'blurred'),
      ('e4', 'c1', '2026-10-01T02:00:00.000Z', 5, 'remembered');
  `);
  const database: TodayDatabase = {
    async getAllAsync<T>(source: string, ...params: unknown[]) {
      return sql.prepare(source).all(...(params as never[])).map((row) => ({ ...row })) as T[];
    },
    async getFirstAsync<T>(source: string, ...params: unknown[]) {
      const row = sql.prepare(source).get(...(params as never[]));
      return (row ? { ...row } : null) as T | null;
    }
  };
  return { sql, database };
}

describe('getPerformanceCards', () => {
  it('lists cached cards for all courses or one course', async () => {
    const { database } = openDatabase();
    assert.equal((await getPerformanceCards(database)).length, 2);
    assert.deepEqual(await getPerformanceCards(database, 'math'), [
      { reviewStep: 2, courseId: 'math', courseTitle: 'Toán', courseExamDate: '2026-12-20' }
    ]);
  });
});

describe('getPerformanceReviews', () => {
  it('keeps reviews of cards no longer cached for all courses, and filters one course', async () => {
    const { database } = openDatabase();
    const all = await getPerformanceReviews(database, '2026-11-01T00:00:00.000Z');
    assert.deepEqual(all.map((row) => row.cardId), ['c1', 'c2', 'gone']);
    assert.deepEqual(all[2], { cardId: 'gone', reviewedAt: '2026-12-03T02:00:00.000Z', grade: 'blurred', confidence: 3, front: '', courseTitle: '' });
    const math = await getPerformanceReviews(database, '2026-11-01T00:00:00.000Z', 'math');
    assert.deepEqual(math.map((row) => [row.cardId, row.front, row.courseTitle]), [['c1', 'Đạo hàm?', 'Toán']]);
  });
});
