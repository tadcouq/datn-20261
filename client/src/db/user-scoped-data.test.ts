import assert from 'node:assert/strict';
import { it } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { CAPTURE_CONFIRM_V8_SQL, CAPTURE_JOBS_V7_SQL, CAPTURE_OCR_SOURCE_V11_SQL, CARD_REVIEW_V9_SQL, CARD_REVIEW_LOG_V13_SQL, CARD_CACHE_V14_SQL, COURSE_CHAPTERS_V12_SQL, clearUserScopedRows, DECK_CACHE_V6_SQL, SERVER_SCOPED_V10_SQL, shouldClearForSessionOwner, type UserScopedDatabase } from './user-scoped-data';

function openDatabase(): { sql: DatabaseSync; database: UserScopedDatabase } {
  const sql = new DatabaseSync(':memory:');
  sql.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE photos (id TEXT PRIMARY KEY);
    CREATE TABLE course_cache (id TEXT PRIMARY KEY);
    CREATE TABLE course_week_cache (id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES course_cache(id) ON DELETE CASCADE);
    CREATE TABLE deck_cache (id TEXT PRIMARY KEY, status TEXT NOT NULL CHECK(status IN ('UPLOADING')));
    CREATE TABLE deck_upload_jobs (id TEXT PRIMARY KEY, local_uri TEXT NOT NULL);
  `);
  sql.exec(CAPTURE_JOBS_V7_SQL);
  sql.exec(CARD_REVIEW_V9_SQL);
  for (const statement of SERVER_SCOPED_V10_SQL) sql.exec(statement);
  sql.exec(CARD_REVIEW_LOG_V13_SQL);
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

it('v12 lets the week cache hold undated chapters, adds course organization and keeps every row', () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE course_cache (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, code TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, cached_at TEXT NOT NULL);
    CREATE TABLE course_week_cache (
      id TEXT PRIMARY KEY NOT NULL, course_id TEXT NOT NULL, title TEXT NOT NULL, position INTEGER NOT NULL,
      starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, cached_at TEXT NOT NULL,
      FOREIGN KEY(course_id) REFERENCES course_cache(id) ON DELETE CASCADE
    );
    CREATE TABLE deck_cache (id TEXT PRIMARY KEY NOT NULL, week_id TEXT NOT NULL REFERENCES course_week_cache(id) ON DELETE CASCADE);
    INSERT INTO course_cache VALUES ('c', 'Học máy', null, 't', 't', 't');
    INSERT INTO course_week_cache VALUES ('w1', 'c', 'Tuần 1', 1, '2026-11-02', '2026-11-09', 't');
  `);
  for (const statement of SERVER_SCOPED_V10_SQL.slice(1)) sql.exec(statement);
  for (const statement of COURSE_CHAPTERS_V12_SQL) sql.exec(statement);

  assert.deepEqual({ ...sql.prepare('SELECT organization FROM course_cache').get() }, { organization: 'WEEK' });
  assert.deepEqual({ ...sql.prepare('SELECT id, title, position, starts_at, ends_at FROM course_week_cache').get() }, { id: 'w1', title: 'Tuần 1', position: 1, starts_at: '2026-11-02', ends_at: '2026-11-09' });
  sql.exec(`INSERT INTO course_week_cache VALUES ('ch1', 'c', 'Chương 1', 2, NULL, NULL, 't')`);
  sql.exec(`UPDATE course_cache SET organization = 'CHAPTER'`);
  assert.throws(() => sql.exec(`UPDATE course_cache SET organization = 'TOPIC'`), /CHECK constraint failed/);
  // The deck cache still points at the rebuilt table.
  sql.exec(`INSERT INTO deck_cache VALUES ('d1', 'ch1')`);
  assert.throws(() => sql.exec(`INSERT INTO deck_cache VALUES ('d2', 'missing')`), /FOREIGN KEY constraint failed/);
});

it('v11 rebuilds capture_jobs to accept CLAUDE_CLI and keeps every row', () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(CAPTURE_JOBS_V7_SQL);
  sql.exec(CAPTURE_CONFIRM_V8_SQL);
  const row = (id: string, source: string) => `
    INSERT INTO capture_jobs (id, course_id, week_id, local_uri, ocr_text, ocr_source, taken_at, idempotency_key, next_attempt_at, created_at, updated_at, confirm_pending, confirm_slide_id)
    VALUES ('${id}', 'c', 'w', 'file:///${id}.jpg', 'chữ', '${source}', 't', 'key-${id}', 't', 't', 't', 1, 'slide-1');`;
  sql.exec(row('old', 'APPLE_VISION'));
  sql.exec(CAPTURE_OCR_SOURCE_V11_SQL);

  assert.deepEqual({ ...sql.prepare('SELECT id, ocr_text, ocr_source, confirm_pending, confirm_slide_id, sync_status FROM capture_jobs').get() }, {
    id: 'old', ocr_text: 'chữ', ocr_source: 'APPLE_VISION', confirm_pending: 1, confirm_slide_id: 'slide-1', sync_status: 'pending'
  });
  sql.exec(row('server', 'CLAUDE_CLI'));
  assert.throws(() => sql.exec(row('bad', 'OTHER')), /CHECK constraint failed/);
  const indexes = sql.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'capture_jobs' AND name LIKE 'capture_jobs_%'").all().map((index: any) => index.name).sort();
  assert.deepEqual(indexes, ['capture_jobs_ready_idx', 'capture_jobs_week_idx']);
});

it('clears every account-scoped table, keeps device photos and returns deck and capture files', async () => {
  const { sql, database } = openDatabase();
  sql.exec(`
    INSERT INTO photos (id) VALUES ('photo-1');
    INSERT INTO course_cache (id) VALUES ('course-1');
    INSERT INTO course_week_cache (id, course_id) VALUES ('week-1', 'course-1');
    INSERT INTO deck_upload_jobs (id, local_uri) VALUES ('job-1', 'file:///docs/deck-uploads/a.pdf');
    INSERT INTO capture_jobs (id, course_id, week_id, local_uri, ocr_source, taken_at, idempotency_key, next_attempt_at, created_at, updated_at)
      VALUES ('capture-1', 'course-1', 'week-1', 'file:///docs/slide-captures/c.jpg', 'APPLE_VISION', 'now', 'key-1', 'now', 'now', 'now');
    INSERT INTO card_cache (id, week_id, course_title, week_title, front, back, next_review_at, cached_at)
      VALUES ('card-1', 'week-1', 'ML', 'Tuần 1', 'Q', 'A', 'now', 'now');
    INSERT INTO card_review_outbox (device_event_id, card_id, reviewed_at, confidence, grade, step_before, step_after, next_review_at, next_attempt_at)
      VALUES ('ev-1', 'card-1', 'now', 3, 'remembered', 0, 1, 'later', 'now');
    INSERT INTO card_review_log (device_event_id, card_id, reviewed_at, confidence, grade)
      VALUES ('ev-0', 'card-1', 'now', 3, 'remembered');
  `);
  sql.exec(DECK_CACHE_V6_SQL);
  sql.exec(deckRow('READY'));

  assert.deepEqual(await clearUserScopedRows(database), [
    'file:///docs/deck-uploads/a.pdf',
    'file:///docs/slide-captures/c.jpg'
  ]);

  for (const table of ['card_review_log', 'card_review_outbox', 'card_cache', 'capture_jobs', 'course_cache', 'course_week_cache', 'deck_cache', 'deck_upload_jobs']) {
    assert.equal((sql.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n, 0, table);
  }
  assert.equal((sql.prepare('SELECT COUNT(*) AS n FROM photos').get() as { n: number }).n, 1);
});

it('v10 drops the group share tables and keeps device photos, reviews and settings', () => {
  const sql = new DatabaseSync(':memory:');
  // The v1 shapes that matter here: share rows point at photos.
  sql.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE photos (id TEXT PRIMARY KEY);
    CREATE TABLE review_logs (id TEXT PRIMARY KEY, photo_id TEXT NOT NULL REFERENCES photos(id) ON DELETE CASCADE);
    CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE course_cache (id TEXT PRIMARY KEY);
    CREATE TABLE upload_jobs (id TEXT PRIMARY KEY, photo_id TEXT NOT NULL REFERENCES photos(id) ON DELETE CASCADE);
    CREATE INDEX upload_jobs_ready_idx ON upload_jobs(id);
    CREATE TABLE shared_copies (photo_id TEXT NOT NULL REFERENCES photos(id) ON DELETE CASCADE, share_id TEXT NOT NULL UNIQUE);
    CREATE TABLE remote_delete_jobs (id TEXT PRIMARY KEY, share_id TEXT NOT NULL UNIQUE);
    INSERT INTO photos (id) VALUES ('photo-1');
    INSERT INTO review_logs (id, photo_id) VALUES ('log-1', 'photo-1');
    INSERT INTO app_settings (key, value) VALUES ('language', 'vi');
    INSERT INTO upload_jobs (id, photo_id) VALUES ('upload-1', 'photo-1');
    INSERT INTO shared_copies (photo_id, share_id) VALUES ('photo-1', 'share-1');
    INSERT INTO remote_delete_jobs (id, share_id) VALUES ('delete-1', 'share-2');
  `);

  for (const statement of SERVER_SCOPED_V10_SQL) sql.exec(statement);

  const objects = (sql.prepare("SELECT name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[])
    .map((row) => row.name);
  assert.deepEqual(objects, ['app_settings', 'course_cache', 'photos', 'review_logs']);
  for (const table of ['photos', 'review_logs', 'app_settings']) {
    assert.equal((sql.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n, 1, table);
  }
});

it('v10 gives cached courses a mode, FULL for rows cached before, and rejects unknown modes', () => {
  const sql = new DatabaseSync(':memory:');
  // The v5 course_cache shape.
  sql.exec(`
    CREATE TABLE course_cache (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, code TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, cached_at TEXT NOT NULL);
    INSERT INTO course_cache VALUES ('old', 'Học máy', NULL, 'now', 'now', 'now');
  `);

  for (const statement of SERVER_SCOPED_V10_SQL) sql.exec(statement);

  assert.deepEqual({ ...(sql.prepare("SELECT mode FROM course_cache WHERE id = 'old'").get() as object) }, { mode: 'FULL' });
  const insert = (id: string, mode: string) => sql.prepare(
    "INSERT INTO course_cache (id, name, created_at, updated_at, cached_at, mode) VALUES (?, 'x', 'now', 'now', 'now', ?)"
  ).run(id, mode);
  insert('notes', 'PHOTO_NOTES');
  insert('free', 'TUTOR_FREE');
  assert.throws(() => insert('bad', 'GROUP'), /CHECK constraint failed/);
  // Sharing is off for rows cached before, and only 0 or 1 is accepted.
  assert.deepEqual({ ...(sql.prepare("SELECT shared_with_server AS s FROM course_cache WHERE id = 'old'").get() as object) }, { s: 0 });
  assert.throws(() => sql.exec("UPDATE course_cache SET shared_with_server = 2 WHERE id = 'old'"), /CHECK constraint failed/);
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

it('v13 keeps a review log seeded from the outbox and gives cached cards a slide', () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(CARD_REVIEW_V9_SQL);
  sql.exec(`
    INSERT INTO card_cache (id, week_id, course_title, week_title, front, back, next_review_at, cached_at)
      VALUES ('card-1', 'week-1', 'ML', 'Tuần 1', 'Q', 'A', 'now', 'now');
    INSERT INTO card_review_outbox (device_event_id, card_id, reviewed_at, confidence, grade, step_before, step_after, next_review_at, next_attempt_at)
      VALUES ('ev-1', 'card-1', '2026-11-28T08:00:00.000Z', 4, 'forgot', 1, 0, 'later', 'now');
  `);
  sql.exec(CARD_REVIEW_LOG_V13_SQL);

  assert.deepEqual({ ...(sql.prepare('SELECT * FROM card_review_log').get() as object) }, {
    device_event_id: 'ev-1', card_id: 'card-1', reviewed_at: '2026-11-28T08:00:00.000Z', confidence: 4, grade: 'forgot'
  });
  assert.equal((sql.prepare('SELECT slide_id FROM card_cache').get() as { slide_id: string | null }).slide_id, null);
  assert.throws(() => sql.exec(`INSERT INTO card_review_log VALUES ('ev-2', 'card-1', 'now', 3, 'maybe')`), /CHECK constraint failed/);
});

it('v14 lets cached cards go past step 3 and keep their course, keeping every row', () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(CARD_REVIEW_V9_SQL);
  sql.exec(`INSERT INTO card_cache (id, week_id, course_title, week_title, front, back, review_step, next_review_at, cached_at)
    VALUES ('card-1', 'week-1', 'ML', 'Tuần 1', 'Q', 'A', 3, 'later', 'now')`);
  sql.exec(CARD_REVIEW_LOG_V13_SQL);
  sql.exec(CARD_CACHE_V14_SQL);

  const row = sql.prepare('SELECT * FROM card_cache').get() as Record<string, unknown>;
  assert.deepEqual([row.id, row.review_step, row.course_id, row.course_exam_date], ['card-1', 3, '', null]);
  sql.exec(`UPDATE card_cache SET review_step = 10, course_id = 'course-1', course_exam_date = '2026-12-20'`);
  assert.throws(() => sql.exec('UPDATE card_cache SET review_step = 11'), /CHECK constraint failed/);
});
