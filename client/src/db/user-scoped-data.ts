import { DECK_STATUSES } from '../domain/deck-status';

/**
 * Migration v6: deck_cache was created with CHECK(status IN ('UPLOADING', …))
 * while the API returns 'UPLOADED', so caching any freshly uploaded deck rolled
 * back the whole transaction. The table is a pure cache, so rebuild it.
 */
export const DECK_CACHE_V6_SQL = `
  DROP TABLE IF EXISTS deck_cache;
  CREATE TABLE deck_cache (
    id TEXT PRIMARY KEY NOT NULL,
    course_id TEXT NOT NULL,
    week_id TEXT NOT NULL,
    title TEXT NOT NULL,
    original_filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN (${DECK_STATUSES.map((status) => `'${status}'`).join(', ')})),
    slide_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    cached_at TEXT NOT NULL,
    FOREIGN KEY(course_id) REFERENCES course_cache(id) ON DELETE CASCADE,
    FOREIGN KEY(week_id) REFERENCES course_week_cache(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS deck_cache_week_idx
    ON deck_cache(course_id, week_id, created_at DESC);
`;

/**
 * Migration v7: outbox + local record of slide captures (Đợt 2). The image stays
 * on the device; only OCR text is sent. A row is kept after sync so the confirm
 * screen can show the photo and the server-side match status.
 */
export const CAPTURE_JOBS_V7_SQL = `
  CREATE TABLE IF NOT EXISTS capture_jobs (
    id TEXT PRIMARY KEY NOT NULL,
    course_id TEXT NOT NULL,
    week_id TEXT NOT NULL,
    local_uri TEXT NOT NULL,
    ocr_text TEXT NOT NULL DEFAULT '',
    ocr_source TEXT NOT NULL CHECK(ocr_source IN ('APPLE_VISION', 'NONE')),
    ocr_confidence REAL,
    note TEXT,
    taken_at TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    server_capture_id TEXT UNIQUE,
    sync_status TEXT NOT NULL DEFAULT 'pending'
      CHECK(sync_status IN ('pending', 'uploading', 'failed', 'blocked', 'synced')),
    match_status TEXT
      CHECK(match_status IS NULL OR match_status IN ('PENDING', 'SUGGESTED', 'CONFIRMED', 'NONE')),
    slide_id TEXT,
    attempt_count INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TEXT NOT NULL,
    last_error TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS capture_jobs_ready_idx
    ON capture_jobs(sync_status, next_attempt_at, created_at);
  CREATE INDEX IF NOT EXISTS capture_jobs_week_idx
    ON capture_jobs(course_id, week_id, taken_at DESC);
`;

/**
 * Migration v8: confirming a slide works offline. The decision is stored as an
 * outbox entry (confirm_pending + confirm_slide_id; NULL slide = "Không thuộc
 * slide") and the last server candidates are cached so the choice can be made
 * without a connection.
 */
export const CAPTURE_CONFIRM_V8_SQL = `
  ALTER TABLE capture_jobs ADD COLUMN confirm_pending INTEGER NOT NULL DEFAULT 0
    CHECK(confirm_pending IN (0, 1));
  ALTER TABLE capture_jobs ADD COLUMN confirm_slide_id TEXT;
  ALTER TABLE capture_jobs ADD COLUMN candidates_json TEXT;
`;

/**
 * Migration v9: Card review offline (Đợt 4). card_cache holds ACCEPTED cards with
 * the device's view of their schedule; card_review_outbox holds append-only review
 * events until POST /reviews/sync accepts them.
 */
export const CARD_REVIEW_V9_SQL = `
  CREATE TABLE IF NOT EXISTS card_cache (
    id TEXT PRIMARY KEY NOT NULL,
    week_id TEXT NOT NULL,
    course_title TEXT NOT NULL,
    week_title TEXT NOT NULL,
    front TEXT NOT NULL,
    back TEXT NOT NULL,
    source_quote TEXT NOT NULL DEFAULT '',
    review_step INTEGER NOT NULL DEFAULT 0 CHECK(review_step BETWEEN 0 AND 3),
    next_review_at TEXT NOT NULL,
    cached_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS card_cache_due_idx ON card_cache(next_review_at);
  CREATE TABLE IF NOT EXISTS card_review_outbox (
    device_event_id TEXT PRIMARY KEY NOT NULL,
    card_id TEXT NOT NULL,
    reviewed_at TEXT NOT NULL,
    confidence INTEGER NOT NULL CHECK(confidence BETWEEN 1 AND 5),
    grade TEXT NOT NULL CHECK(grade IN ('remembered', 'blurred', 'forgot')),
    step_before INTEGER NOT NULL,
    step_after INTEGER NOT NULL,
    next_review_at TEXT NOT NULL,
    attempt_count INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TEXT NOT NULL,
    last_error TEXT
  );
  CREATE INDEX IF NOT EXISTS card_review_outbox_ready_idx
    ON card_review_outbox(next_attempt_at, reviewed_at);
`;

/**
 * Migration v10 (Đợt 8): one statement block per change, run in order, so later
 * changes of the same release append an entry here.
 * - Invite groups and photo shares were removed: drop their upload/delete queues
 *   and the local share links created in v1.
 * - Courses have a mode chosen at creation; cached rows from before are FULL.
 */
export const SERVER_SCOPED_V10_SQL: readonly string[] = [
  `
  DROP TABLE IF EXISTS upload_jobs;
  DROP TABLE IF EXISTS shared_copies;
  DROP TABLE IF EXISTS remote_delete_jobs;
  `,
  `
  ALTER TABLE course_cache ADD COLUMN mode TEXT NOT NULL DEFAULT 'FULL'
    CHECK(mode IN ('TUTOR_FREE', 'PHOTO_NOTES', 'FULL'));
  `,
  `
  ALTER TABLE course_cache ADD COLUMN shared_with_server INTEGER NOT NULL DEFAULT 0
    CHECK(shared_with_server IN (0, 1));
  `
];

/**
 * Migration v11: captures can be read by Claude Agent (server) instead of Vision, so
 * ocr_source also accepts CLAUDE_CLI. SQLite cannot change a CHECK in place: rebuild
 * capture_jobs (v7 + v8 columns) and copy every row.
 */
export const CAPTURE_OCR_SOURCE_V11_SQL = `
  CREATE TABLE capture_jobs_v11 (
    id TEXT PRIMARY KEY NOT NULL,
    course_id TEXT NOT NULL,
    week_id TEXT NOT NULL,
    local_uri TEXT NOT NULL,
    ocr_text TEXT NOT NULL DEFAULT '',
    ocr_source TEXT NOT NULL CHECK(ocr_source IN ('APPLE_VISION', 'CLAUDE_CLI', 'NONE')),
    ocr_confidence REAL,
    note TEXT,
    taken_at TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    server_capture_id TEXT UNIQUE,
    sync_status TEXT NOT NULL DEFAULT 'pending'
      CHECK(sync_status IN ('pending', 'uploading', 'failed', 'blocked', 'synced')),
    match_status TEXT
      CHECK(match_status IS NULL OR match_status IN ('PENDING', 'SUGGESTED', 'CONFIRMED', 'NONE')),
    slide_id TEXT,
    attempt_count INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TEXT NOT NULL,
    last_error TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    confirm_pending INTEGER NOT NULL DEFAULT 0 CHECK(confirm_pending IN (0, 1)),
    confirm_slide_id TEXT,
    candidates_json TEXT
  );
  INSERT INTO capture_jobs_v11 (
    id, course_id, week_id, local_uri, ocr_text, ocr_source, ocr_confidence, note, taken_at,
    idempotency_key, server_capture_id, sync_status, match_status, slide_id, attempt_count,
    next_attempt_at, last_error, created_at, updated_at, confirm_pending, confirm_slide_id, candidates_json
  )
  SELECT
    id, course_id, week_id, local_uri, ocr_text, ocr_source, ocr_confidence, note, taken_at,
    idempotency_key, server_capture_id, sync_status, match_status, slide_id, attempt_count,
    next_attempt_at, last_error, created_at, updated_at, confirm_pending, confirm_slide_id, candidates_json
  FROM capture_jobs;
  DROP TABLE capture_jobs;
  ALTER TABLE capture_jobs_v11 RENAME TO capture_jobs;
  CREATE INDEX capture_jobs_ready_idx
    ON capture_jobs(sync_status, next_attempt_at, created_at);
  CREATE INDEX capture_jobs_week_idx
    ON capture_jobs(course_id, week_id, taken_at DESC);
`;

/**
 * Migration v12 (Đợt 11): a FULL course can be organised by chapters, which have no dates.
 * - course_cache gains the organization.
 * - course_week_cache is rebuilt with nullable starts_at/ends_at, copying every row. Dropping the old table
 *   empties deck_cache through its foreign key; that is a pure cache and refills from the server.
 */
export const COURSE_CHAPTERS_V12_SQL: readonly string[] = [
  `
  ALTER TABLE course_cache ADD COLUMN organization TEXT NOT NULL DEFAULT 'WEEK'
    CHECK(organization IN ('WEEK', 'CHAPTER'));
  `,
  `
  CREATE TABLE course_week_cache_v12 (
    id TEXT PRIMARY KEY NOT NULL,
    course_id TEXT NOT NULL,
    title TEXT NOT NULL,
    position INTEGER NOT NULL,
    starts_at TEXT,
    ends_at TEXT,
    cached_at TEXT NOT NULL,
    FOREIGN KEY(course_id) REFERENCES course_cache(id) ON DELETE CASCADE
  );
  INSERT INTO course_week_cache_v12 (id, course_id, title, position, starts_at, ends_at, cached_at)
    SELECT id, course_id, title, position, starts_at, ends_at, cached_at FROM course_week_cache;
  DROP TABLE course_week_cache;
  ALTER TABLE course_week_cache_v12 RENAME TO course_week_cache;
  CREATE INDEX IF NOT EXISTS course_week_cache_course_idx
    ON course_week_cache(course_id, position);
  `
];

/**
 * Migration v13 (Đợt 13): card_review_log keeps every card review on the device after the outbox
 * is pushed, so the Progress tab can count card reviews; reviews still in the outbox seed it.
 * card_cache.slide_id lets a card being reviewed open its source slide.
 */
export const CARD_REVIEW_LOG_V13_SQL = `
  CREATE TABLE IF NOT EXISTS card_review_log (
    device_event_id TEXT PRIMARY KEY NOT NULL,
    card_id TEXT NOT NULL,
    reviewed_at TEXT NOT NULL,
    confidence INTEGER NOT NULL CHECK(confidence BETWEEN 1 AND 5),
    grade TEXT NOT NULL CHECK(grade IN ('remembered', 'blurred', 'forgot'))
  );
  CREATE INDEX IF NOT EXISTS card_review_log_reviewed_idx ON card_review_log(reviewed_at);
  INSERT OR IGNORE INTO card_review_log (device_event_id, card_id, reviewed_at, confidence, grade)
    SELECT device_event_id, card_id, reviewed_at, confidence, grade FROM card_review_outbox;
  ALTER TABLE card_cache ADD COLUMN slide_id TEXT;
`;

/**
 * Migration v14 (Đợt 15): card_cache is rebuilt without the 0–3 step limit (steps go on to 10) and keeps
 * the course id and exam date, so the review screen can filter by course offline. Old rows get an empty
 * course id until the next refresh replaces the cache.
 */
export const CARD_CACHE_V14_SQL = `
  CREATE TABLE card_cache_v14 (
    id TEXT PRIMARY KEY NOT NULL,
    week_id TEXT NOT NULL,
    slide_id TEXT,
    course_id TEXT NOT NULL DEFAULT '',
    course_exam_date TEXT,
    course_title TEXT NOT NULL,
    week_title TEXT NOT NULL,
    front TEXT NOT NULL,
    back TEXT NOT NULL,
    source_quote TEXT NOT NULL DEFAULT '',
    review_step INTEGER NOT NULL DEFAULT 0 CHECK(review_step BETWEEN 0 AND 10),
    next_review_at TEXT NOT NULL,
    cached_at TEXT NOT NULL
  );
  INSERT INTO card_cache_v14 (id, week_id, slide_id, course_title, week_title, front, back, source_quote, review_step, next_review_at, cached_at)
    SELECT id, week_id, slide_id, course_title, week_title, front, back, source_quote, review_step, next_review_at, cached_at FROM card_cache;
  DROP TABLE card_cache;
  ALTER TABLE card_cache_v14 RENAME TO card_cache;
  CREATE INDEX IF NOT EXISTS card_cache_due_idx ON card_cache(next_review_at);
`;

export interface UserScopedDatabase {
  getAllAsync<T>(source: string, ...params: unknown[]): Promise<T[]>;
  runAsync(source: string, ...params: unknown[]): Promise<unknown>;
  withTransactionAsync(action: () => Promise<void>): Promise<void>;
}

/**
 * Deletes every row that belongs to the signed-in account (server caches and
 * pending server work). Local-first Photo v1 data is device data and is kept.
 * Returns the local file URIs of pending deck uploads and slide captures so
 * callers can delete them.
 */
export async function clearUserScopedRows(database: UserScopedDatabase): Promise<string[]> {
  let uris: string[] = [];
  await database.withTransactionAsync(async () => {
    const rows = await database.getAllAsync<{ local_uri: string }>(
      'SELECT local_uri FROM deck_upload_jobs UNION ALL SELECT local_uri FROM capture_jobs'
    );
    uris = rows.map((row) => row.local_uri);
    for (const table of [
      'card_review_log',
      'card_review_outbox',
      'card_cache',
      'capture_jobs',
      'deck_upload_jobs',
      'deck_cache',
      'course_week_cache',
      'course_cache'
    ]) {
      await database.runAsync(`DELETE FROM ${table}`);
    }
  });
  return uris;
}

/** Data cached for one account must never be shown to, or uploaded as, another. */
export function shouldClearForSessionOwner(previousOwnerId: string | null, nextUserId: string): boolean {
  return previousOwnerId !== nextUserId;
}
