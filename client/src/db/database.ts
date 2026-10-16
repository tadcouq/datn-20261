import * as SQLite from 'expo-sqlite';

let databasePromise: Promise<SQLite.SQLiteDatabase> | undefined;

async function migrate(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      applied_at TEXT NOT NULL
    );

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

    INSERT OR IGNORE INTO schema_migrations(version, applied_at)
      VALUES (1, datetime('now'));
    INSERT OR IGNORE INTO schema_migrations(version, applied_at)
      VALUES (2, datetime('now'));
    INSERT OR IGNORE INTO schema_migrations(version, applied_at)
      VALUES (3, datetime('now'));
    INSERT OR IGNORE INTO schema_migrations(version, applied_at)
      VALUES (4, datetime('now'));
  `);
}

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  databasePromise ??= SQLite.openDatabaseAsync('studysnap.db').then(async (database) => {
    await migrate(database);
    return database;
  });
  return databasePromise;
}
