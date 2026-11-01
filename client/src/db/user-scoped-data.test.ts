import assert from 'node:assert/strict';
import { it } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { CAPTURE_JOBS_V7_SQL, CARD_REVIEW_V9_SQL, clearUserScopedRows, DECK_CACHE_V6_SQL, shouldClearForSessionOwner, type UserScopedDatabase } from './user-scoped-data';

function openDatabase(): { sql: DatabaseSync; database: UserScopedDatabase } {
  const sql = new DatabaseSync(':memory:');
  sql.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE photos (id TEXT PRIMARY KEY);
    CREATE TABLE course_cache (id TEXT PRIMARY KEY);
    CREATE TABLE course_week_cache (id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES course_cache(id) ON DELETE CASCADE);
    CREATE TABLE deck_cache (id TEXT PRIMARY KEY, status TEXT NOT NULL CHECK(status IN ('UPLOADING')));
    CREATE TABLE deck_upload_jobs (id TEXT PRIMARY KEY, local_uri TEXT NOT NULL);
    CREATE TABLE upload_jobs (id TEXT PRIMARY KEY);
    CREATE TABLE shared_copies (share_id TEXT PRIMARY KEY);
    CREATE TABLE remote_delete_jobs (id TEXT PRIMARY KEY);
  `);
  sql.exec(CAPTURE_JOBS_V7_SQL);
  sql.exec(CARD_REVIEW_V9_SQL);
  const database: UserScopedDatabase = {
    async getAllAsync<T>(source: string, ...params: unknown[]) {
      return sql.prepare(source).all(...(params as [])) as T[];
    },
    async runAsync(source: string, ...params: unknown[]) {
      return sql.prepare(source).run(...(params as []));
    },
    async withTransactionAsync(action) {
      sql.exec('BEGIN');
      try {
        await action();
        sql.exec('COMMIT');
      } catch (error) {
        sql.exec('ROLLBACK');
        throw error;
      }
    }
  };
  return { sql, database };
}

const deckRow = (status: string) => `
  INSERT INTO deck_cache (id, course_id, week_id, title, original_filename, mime_type, status, created_at, updated_at, cached_at)
  VALUES ('deck-${status}', 'course-1', 'week-1', 't', 'f.pdf', 'application/pdf', '${status}', 'now', 'now', 'now')`;

it('v6 rebuilds deck_cache so every API deck status is accepted', () => {
  const { sql } = openDatabase();
  sql.exec(`INSERT INTO course_cache (id) VALUES ('course-1'); INSERT INTO course_week_cache (id, course_id) VALUES ('week-1', 'course-1');`);
  sql.exec(DECK_CACHE_V6_SQL);

  for (const status of ['UPLOADED', 'PROCESSING', 'READY', 'FAILED']) sql.exec(deckRow(status));
  assert.throws(() => sql.exec(deckRow('UPLOADING')), /CHECK constraint failed/);
});

it('clears every account-scoped table, keeps device photos and returns deck and capture files', async () => {
  const { sql, database } = openDatabase();
  sql.exec(`
    INSERT INTO photos (id) VALUES ('photo-1');
    INSERT INTO course_cache (id) VALUES ('course-1');
    INSERT INTO course_week_cache (id, course_id) VALUES ('week-1', 'course-1');
    INSERT INTO deck_upload_jobs (id, local_uri) VALUES ('job-1', 'file:///docs/deck-uploads/a.pdf');
    INSERT INTO upload_jobs (id) VALUES ('upload-1');
    INSERT INTO shared_copies (share_id) VALUES ('share-1');
    INSERT INTO remote_delete_jobs (id) VALUES ('delete-1');
    INSERT INTO capture_jobs (id, course_id, week_id, local_uri, ocr_source, taken_at, idempotency_key, next_attempt_at, created_at, updated_at)
      VALUES ('capture-1', 'course-1', 'week-1', 'file:///docs/slide-captures/c.jpg', 'APPLE_VISION', 'now', 'key-1', 'now', 'now', 'now');
    INSERT INTO card_cache (id, week_id, course_title, week_title, front, back, next_review_at, cached_at)
      VALUES ('card-1', 'week-1', 'ML', 'Tuần 1', 'Q', 'A', 'now', 'now');
    INSERT INTO card_review_outbox (device_event_id, card_id, reviewed_at, confidence, grade, step_before, step_after, next_review_at, next_attempt_at)
      VALUES ('ev-1', 'card-1', 'now', 3, 'remembered', 0, 1, 'later', 'now');
  `);
  sql.exec(DECK_CACHE_V6_SQL);
  sql.exec(deckRow('READY'));

  assert.deepEqual(await clearUserScopedRows(database), [
    'file:///docs/deck-uploads/a.pdf',
    'file:///docs/slide-captures/c.jpg'
  ]);

  for (const table of ['card_review_outbox', 'card_cache', 'capture_jobs', 'course_cache', 'course_week_cache', 'deck_cache', 'deck_upload_jobs', 'upload_jobs', 'shared_copies', 'remote_delete_jobs']) {
    assert.equal((sql.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n, 0, table);
  }
  assert.equal((sql.prepare('SELECT COUNT(*) AS n FROM photos').get() as { n: number }).n, 1);
});

it('clears local account data whenever the signed-in user changes', () => {
  assert.equal(shouldClearForSessionOwner(null, 'user-a'), true);
  assert.equal(shouldClearForSessionOwner('user-a', 'user-b'), true);
  assert.equal(shouldClearForSessionOwner('user-a', 'user-a'), false);
});

it('v7 capture outbox rejects unknown OCR sources and match statuses', () => {
  const { sql } = openDatabase();
  const insert = (source: string, match: string | null) => sql.prepare(
    `INSERT INTO capture_jobs (id, course_id, week_id, local_uri, ocr_source, match_status, taken_at, idempotency_key, next_attempt_at, created_at, updated_at)
     VALUES (?, 'c', 'w', 'u', ?, ?, 'now', ?, 'now', 'now', 'now')`
  ).run(`${source}-${match}`, source, match, `${source}-${match}`);
  insert('APPLE_VISION', 'SUGGESTED');
  insert('NONE', null);
  assert.throws(() => insert('SERVER', null), /CHECK constraint failed/);
  assert.throws(() => insert('NONE', 'AUTO'), /CHECK constraint failed/);
});
