import { refreshReviewWidget } from '../widgets/publish';
import { exportJson } from '../platform/export-file';
import { removeAllCaptures } from '../platform/capture-storage';
import { getDatabase } from '../db/database';
import { refreshReviewReminder, saveReminderSettings } from '../reminders/review-reminder';

export async function exportLocalMetadata(): Promise<void> {
  const database = await getDatabase();
  const [photos, reviewLogs] = await Promise.all([
    database.getAllAsync('SELECT id, width, height, subject_name, note, captured_at, captured_local_date, device_timezone, review_step, next_review_at, last_review_at, created_at FROM photos WHERE deleted_at IS NULL ORDER BY captured_at ASC'),
    database.getAllAsync('SELECT * FROM review_logs ORDER BY reviewed_at ASC')
  ]);
  await exportJson(JSON.stringify({
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    note: 'Tệp này chứa metadata và lịch ôn; ảnh gốc vẫn nằm trong vùng riêng của ứng dụng.',
    photos,
    reviewLogs
  }, null, 2));
}

export async function deleteAllLocalData(): Promise<void> {
  const currentSettings = { enabled: false, hour: 20, minute: 0 };
  await saveReminderSettings(currentSettings);
  await refreshReviewReminder();
  const database = await getDatabase();
  await database.withTransactionAsync(async () => {
    await database.runAsync('DELETE FROM remote_delete_jobs');
    await database.runAsync('DELETE FROM photos');
    // Preserve the server selection so an existing session cannot move to another API.
    await database.runAsync("DELETE FROM app_settings WHERE key NOT IN ('developerSettings', 'themeMode', 'language')");
  });
  // Always attempt both cleanups; a widget failure must not leave image files behind.
  await Promise.all([refreshReviewWidget(), removeAllCaptures()]);
}
