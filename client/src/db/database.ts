import * as SQLite from 'expo-sqlite';
import { runMigrations, type DatabaseMigration } from './migrations';
import { CAPTURE_CONFIRM_V8_SQL, CAPTURE_JOBS_V7_SQL, CAPTURE_OCR_SOURCE_V11_SQL, CARD_REVIEW_V9_SQL, CARD_REVIEW_LOG_V13_SQL, CARD_CACHE_V14_SQL, COURSE_CHAPTERS_V12_SQL, DECK_CACHE_V6_SQL, SERVER_SCOPED_V10_SQL } from './user-scoped-data';

let databasePromise: Promise<SQLite.SQLiteDatabase> | undefined;

const migrations: readonly DatabaseMigration[] = [
  {
    version: 1,
    async up(database) {
      await database.execAsync(`
        CREATE TABLE IF NOT EXISTS photos (
          id TEXT PRIMARY KEY NOT NULL,
          uri TEXT NOT NULL UNIQUE,
          width INTEGER NOT NULL CHECK(width > 0),
          height INTEGER NOT NULL CHECK(height > 0),
          subject_name TEXT NOT NULL DEFAULT 'Chưa phân loại',
          note TEXT,
          captured_at TEXT NOT NULL,
          captured_local_date TEXT NOT NULL,
          device_timezone TEXT NOT NULL,
          review_step INTEGER NOT NULL DEFAULT 0,
          next_review_at TEXT NOT NULL,
          last_review_at TEXT,
          created_at TEXT NOT NULL,
          deleted_at TEXT
        );
        CREATE INDEX IF NOT EXISTS photos_library_idx
          ON photos(captured_at DESC) WHERE deleted_at IS NULL;
        CREATE INDEX IF NOT EXISTS photos_due_idx
          ON photos(next_review_at, captured_at) WHERE deleted_at IS NULL;

        CREATE TABLE IF NOT EXISTS review_logs (
          id TEXT PRIMARY KEY NOT NULL,
          photo_id TEXT NOT NULL,
          confidence INTEGER NOT NULL CHECK(confidence BETWEEN 1 AND 5),
          rating TEXT NOT NULL CHECK(rating IN ('remembered', 'blurred', 'forgot')),
          reviewed_at TEXT NOT NULL,
          previous_step INTEGER NOT NULL,
          next_step INTEGER NOT NULL,
          FOREIGN KEY(photo_id) REFERENCES photos(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS review_logs_photo_idx
          ON review_logs(photo_id, reviewed_at DESC);

        -- upload_jobs, shared_copies and remote_delete_jobs (Group v1) are dropped in v10.
        CREATE TABLE IF NOT EXISTS upload_jobs (
          id TEXT PRIMARY KEY NOT NULL,
          photo_id TEXT NOT NULL,
          group_id TEXT NOT NULL,
          idempotency_key TEXT NOT NULL UNIQUE,
          status TEXT NOT NULL DEFAULT 'pending'
            CHECK(status IN ('pending', 'uploading', 'failed')),
          attempt_count INTEGER NOT NULL DEFAULT 0,
          next_attempt_at TEXT NOT NULL,
          last_error TEXT,
          created_at TEXT NOT NULL,
          FOREIGN KEY(photo_id) REFERENCES photos(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS upload_jobs_ready_idx
          ON upload_jobs(status, next_attempt_at);

        CREATE TABLE IF NOT EXISTS shared_copies (
          photo_id TEXT NOT NULL,
          group_id TEXT NOT NULL,
          share_id TEXT NOT NULL UNIQUE,
          created_at TEXT NOT NULL,
          PRIMARY KEY(photo_id, group_id),
          FOREIGN KEY(photo_id) REFERENCES photos(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS remote_delete_jobs (
          id TEXT PRIMARY KEY NOT NULL,
          group_id TEXT NOT NULL,
          share_id TEXT NOT NULL UNIQUE,
          status TEXT NOT NULL DEFAULT 'pending'
            CHECK(status IN ('pending', 'deleting', 'failed')),
          attempt_count INTEGER NOT NULL DEFAULT 0,
          next_attempt_at TEXT NOT NULL,
          last_error TEXT,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS remote_delete_jobs_ready_idx
          ON remote_delete_jobs(status, next_attempt_at);

        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
    }
  },
  { version: 2, async up() {} },
  { version: 3, async up() {} },
  { version: 4, async up() {} },
  {
    version: 5,
    async up(database) {
      await database.execAsync(`
        CREATE TABLE IF NOT EXISTS course_cache (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          code TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          cached_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS course_cache_updated_idx
          ON course_cache(updated_at DESC);

        CREATE TABLE IF NOT EXISTS course_week_cache (
          id TEXT PRIMARY KEY NOT NULL,
          course_id TEXT NOT NULL,
          title TEXT NOT NULL,
          position INTEGER NOT NULL,
          starts_at TEXT NOT NULL,
          ends_at TEXT NOT NULL,
          cached_at TEXT NOT NULL,
          FOREIGN KEY(course_id) REFERENCES course_cache(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS course_week_cache_course_idx
          ON course_week_cache(course_id, position);

        CREATE TABLE IF NOT EXISTS deck_cache (
          id TEXT PRIMARY KEY NOT NULL,
          course_id TEXT NOT NULL,
          week_id TEXT NOT NULL,
          title TEXT NOT NULL,
          original_filename TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('UPLOADING', 'PROCESSING', 'READY', 'FAILED')),
          slide_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          cached_at TEXT NOT NULL,
          FOREIGN KEY(course_id) REFERENCES course_cache(id) ON DELETE CASCADE,
          FOREIGN KEY(week_id) REFERENCES course_week_cache(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS deck_cache_week_idx
          ON deck_cache(course_id, week_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS deck_upload_jobs (
          id TEXT PRIMARY KEY NOT NULL,
          course_id TEXT NOT NULL,
          week_id TEXT NOT NULL,
          title TEXT NOT NULL,
          local_uri TEXT NOT NULL,
          filename TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          file_size INTEGER,
          idempotency_key TEXT NOT NULL UNIQUE,
          status TEXT NOT NULL DEFAULT 'pending'
            CHECK(status IN ('pending', 'uploading', 'failed', 'blocked')),
          attempt_count INTEGER NOT NULL DEFAULT 0,
          next_attempt_at TEXT NOT NULL,
          last_error TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS deck_upload_jobs_ready_idx
          ON deck_upload_jobs(status, next_attempt_at, created_at);
      `);
    }
  },
  {
    version: 6,
    async up(database) {
      await database.execAsync(DECK_CACHE_V6_SQL);
    }
  },
  {
    version: 7,
    async up(database) {
      await database.execAsync(CAPTURE_JOBS_V7_SQL);
    }
  },
  {
    version: 8,
    async up(database) {
      await database.execAsync(CAPTURE_CONFIRM_V8_SQL);
    }
  },
  {
    version: 9,
    async up(database) {
      await database.execAsync(CARD_REVIEW_V9_SQL);
    }
  },
  {
    version: 10,
    async up(database) {
      for (const statement of SERVER_SCOPED_V10_SQL) await database.execAsync(statement);
    }
  },
  {
    version: 11,
    async up(database) {
      await database.execAsync(CAPTURE_OCR_SOURCE_V11_SQL);
    }
  },
  {
    version: 12,
    async up(database) {
      for (const statement of COURSE_CHAPTERS_V12_SQL) await database.execAsync(statement);
    }
  },
  {
    version: 13,
    async up(database) {
      await database.execAsync(CARD_REVIEW_LOG_V13_SQL);
    }
  },
  {
    version: 14,
    async up(database) {
      await database.execAsync(CARD_CACHE_V14_SQL);
    }
  }
];

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  databasePromise ??= SQLite.openDatabaseAsync('studysnap.db').then(async (database) => {
    await runMigrations(database, migrations);
    return database;
  });
  return databasePromise;
}
