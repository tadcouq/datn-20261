import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { t } from '../i18n/core';
export async function exportJson(contents: string): Promise<void> {
  if (!FileSystem.cacheDirectory) throw new Error('Không có thư mục tạm để xuất dữ liệu.');
  if (!(await Sharing.isAvailableAsync())) throw new Error('Thiết bị không hỗ trợ bảng chia sẻ.');
  const destination = `${FileSystem.cacheDirectory}studysnap-export-${Date.now()}.json`;
  await FileSystem.writeAsStringAsync(destination, contents);
  await Sharing.shareAsync(destination, { mimeType: 'application/json', dialogTitle: t('Xuất dữ liệu StudySnap') });
}
