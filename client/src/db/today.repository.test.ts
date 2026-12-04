import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { getLocalTodayCounts, getStudyDays, type TodayDatabase } from './today.repository';

// Column names copied from the real schema (database.ts, user-scoped-data.ts); only the columns the queries read.
function openDatabase(): { sql: DatabaseSync; database: TodayDatabase } {
  const sql = new DatabaseSync(':memory:');
  sql.exec(`
    CREATE TABLE course_cache (id TEXT PRIMARY KEY, name TEXT NOT NULL, mode TEXT NOT NULL);
    CREATE TABLE deck_cache (id TEXT PRIMARY KEY, course_id TEXT NOT NULL);
    CREATE TABLE deck_upload_jobs (id TEXT PRIMARY KEY, course_id TEXT NOT NULL);
    CREATE TABLE card_cache (id TEXT PRIMARY KEY, next_review_at TEXT NOT NULL, slide_id TEXT, course_id TEXT NOT NULL DEFAULT '');
    CREATE TABLE card_review_log (device_event_id TEXT PRIMARY KEY, reviewed_at TEXT NOT NULL);
    CREATE TABLE review_logs (id TEXT PRIMARY KEY, reviewed_at TEXT NOT NULL);
    CREATE TABLE capture_jobs (id TEXT PRIMARY KEY, taken_at TEXT NOT NULL, match_status TEXT);
    CREATE TABLE photos (id TEXT PRIMARY KEY, captured_local_date TEXT NOT NULL, deleted_at TEXT);
  `);
  const database: TodayDatabase = {
    async getAllAsync<T>(source: string, ...params: unknown[]) {
      return sql.prepare(source).all(...(params as never[])) as T[];
    },
    async getFirstAsync<T>(source: string, ...params: unknown[]) {
      return (sql.prepare(source).get(...(params as never[])) ?? null) as T | null;
    }
  };
  return { sql, database };
}

const now = new Date(2026, 11, 5, 12);

describe('getLocalTodayCounts', () => {
  it('counts due cards, captures waiting for a slide and a FULL course without slides', async () => {
    const { sql, database } = openDatabase();
    sql.exec(`
      INSERT INTO course_cache VALUES ('a', 'Ảnh', 'PHOTO_NOTES'), ('f', 'Toán', 'FULL'), ('g', 'Lý', 'FULL');
      INSERT INTO deck_cache VALUES ('d1', 'g');
      INSERT INTO card_cache VALUES ('c1', '${new Date(2026, 11, 5, 8).toISOString()}', NULL, 'f'), ('c2', '${new Date(2026, 11, 9).toISOString()}', NULL, 'f');
      INSERT INTO capture_jobs VALUES ('j1', '${now.toISOString()}', 'SUGGESTED'), ('j2', '${now.toISOString()}', 'CONFIRMED');
      INSERT INTO photos VALUES ('p1', '2026-12-01', NULL), ('p2', '2026-12-01', '2026-12-02');
      INSERT INTO card_review_log VALUES ('r1', '${now.toISOString()}');
    `);
    assert.deepEqual(await getLocalTodayCounts(database, now), {
      dueCards: 1,
      pendingCaptures: 1,
      fullCourseWithoutDeck: { id: 'f', title: 'Toán' },
      courseCount: 3,
      deckCount: 1,
      captureCount: 3,
      reviewCount: 1
    });
  });

  it('counts accepted cards made from a slide as slides already uploaded', async () => {
    const { sql, database } = openDatabase();
    sql.exec(`INSERT INTO card_cache VALUES ('c1', '${new Date(2026, 11, 9).toISOString()}', 's1', 'f');`);
    assert.ok((await getLocalTodayCounts(database, now)).deckCount > 0);
  });

  it('does not ask to upload slides for a course whose cards came from slides', async () => {
    const { sql, database } = openDatabase();
    sql.exec(`INSERT INTO course_cache VALUES ('f', 'Toán', 'FULL'); INSERT INTO card_cache VALUES ('c1', '${new Date(2026, 11, 9).toISOString()}', 's1', 'f');`);
    assert.equal((await getLocalTodayCounts(database, now)).fullCourseWithoutDeck, null);
  });

  it('treats a queued upload as slides for the course', async () => {
    const { sql, database } = openDatabase();
    sql.exec(`INSERT INTO course_cache VALUES ('f', 'Toán', 'FULL'); INSERT INTO deck_upload_jobs VALUES ('u1', 'f');`);
    assert.equal((await getLocalTodayCounts(database, now)).fullCourseWithoutDeck, null);
  });
});

describe('getStudyDays', () => {
  it('merges reviews and captures by device-local day inside the range', async () => {
    const { sql, database } = openDatabase();
    sql.exec(`
      INSERT INTO card_review_log VALUES ('r1', '${new Date(2026, 10, 30, 23, 30).toISOString()}'), ('r2', '${new Date(2026, 11, 3, 9).toISOString()}');
      INSERT INTO review_logs VALUES ('v1', '${new Date(2026, 11, 3, 10).toISOString()}');
      INSERT INTO capture_jobs VALUES ('j1', '${new Date(2026, 11, 3, 11).toISOString()}', 'CONFIRMED');
      INSERT INTO photos VALUES ('p1', '2026-12-04', NULL), ('p2', '2026-12-04', '2026-12-04');
    `);
    assert.deepEqual(await getStudyDays(database, '2026-12-01', '2026-12-31'), [
      { localDate: '2026-12-03', reviews: 2, captures: 1 },
      { localDate: '2026-12-04', reviews: 0, captures: 1 }
    ]);
  });
});
