import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { getDatabase } from '../db/database';
import { refreshReviewReminder, saveReminderSettings } from '../reminders/review-reminder';

export async function exportLocalMetadata(): Promise<void> {
  if (!FileSystem.cacheDirectory) throw new Error('Không có thư mục tạm để xuất dữ liệu.');
  if (!(await Sharing.isAvailableAsync())) throw new Error('Thiết bị không hỗ trợ bảng chia sẻ.');
  const database = await getDatabase();
  const [photos, reviewLogs] = await Promise.all([
    database.getAllAsync('SELECT * FROM photos WHERE deleted_at IS NULL ORDER BY captured_at ASC'),
    database.getAllAsync('SELECT * FROM review_logs ORDER BY reviewed_at ASC')
  ]);
  const destination = `${FileSystem.cacheDirectory}studysnap-export-${Date.now()}.json`;
  await FileSystem.writeAsStringAsync(destination, JSON.stringify({
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    note: 'Tệp này chứa metadata và lịch ôn; ảnh gốc vẫn nằm trong vùng riêng của ứng dụng.',
    photos,
    reviewLogs
  }, null, 2));
  await Sharing.shareAsync(destination, { mimeType: 'application/json', dialogTitle: 'Xuất dữ liệu StudySnap' });
}

export async function deleteAllLocalData(): Promise<void> {
  const currentSettings = { enabled: false, hour: 20, minute: 0 };
  await saveReminderSettings(currentSettings);
  await refreshReviewReminder();
  const database = await getDatabase();
  await database.withTransactionAsync(async () => {
    await database.runAsync('DELETE FROM remote_delete_jobs');
    await database.runAsync('DELETE FROM photos');
    await database.runAsync('DELETE FROM app_settings');
  });
  if (FileSystem.documentDirectory) {
    await FileSystem.deleteAsync(`${FileSystem.documentDirectory}captures/`, { idempotent: true });
  }
}
