export interface MigrationDatabase {
  execAsync(source: string): Promise<void>;
  getAllAsync<T>(source: string, ...params: unknown[]): Promise<T[]>;
  runAsync(source: string, ...params: unknown[]): Promise<unknown>;
  withTransactionAsync(action: () => Promise<void>): Promise<void>;
}

export interface DatabaseMigration {
  version: number;
  up(database: MigrationDatabase): Promise<void>;
}

export function pendingMigrationVersions(
  appliedVersions: readonly number[],
  availableVersions: readonly number[]
): number[] {
  const unique = new Set(availableVersions);
  if (unique.size !== availableVersions.length) throw new Error('Duplicate migration version');
  const applied = new Set(appliedVersions);
  return [...unique].filter((version) => !applied.has(version)).sort((left, right) => left - right);
}

export async function runMigrations(
  database: MigrationDatabase,
  migrations: readonly DatabaseMigration[]
): Promise<void> {
  await database.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);
  const appliedRows = await database.getAllAsync<{ version: number }>(
    'SELECT version FROM schema_migrations ORDER BY version ASC'
  );
  const pending = pendingMigrationVersions(
    appliedRows.map((row) => row.version),
    migrations.map((migration) => migration.version)
  );
  const byVersion = new Map(migrations.map((migration) => [migration.version, migration]));
  for (const version of pending) {
    const migration = byVersion.get(version);
    if (!migration) continue;
    await database.withTransactionAsync(async () => {
      await migration.up(database);
      await database.runAsync(
        'INSERT INTO schema_migrations(version, applied_at) VALUES (?, ?)',
        version,
        new Date().toISOString()
      );
    });
  }
}
