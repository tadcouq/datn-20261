import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, SafeAreaView, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  getReminderSettings,
  refreshReviewReminder,
  requestReminderPermission,
  saveReminderSettings
} from '@/reminders/review-reminder';
import { colors } from '@/theme/colors';
import { deleteAllLocalData, exportLocalMetadata } from '@/privacy/local-data';

const HOURS = [18, 19, 20, 21, 22];

export default function SettingsScreen() {
  const [enabled, setEnabled] = useState(false);
  const [hour, setHour] = useState(20);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    getReminderSettings().then((settings) => {
      setEnabled(settings.enabled);
      setHour(settings.hour);
      setBusy(false);
    });
  }, []);

  async function toggleReminder(value: boolean): Promise<void> {
    setBusy(true);
    try {
      if (value && !(await requestReminderPermission())) {
        Alert.alert('Chưa có quyền thông báo', 'Bạn có thể cấp quyền trong cài đặt hệ điều hành.', [
          { text: 'Để sau', style: 'cancel' },
          { text: 'Mở cài đặt', onPress: () => void Linking.openSettings() }
        ]);
        return;
      }
      setEnabled(value);
      await saveReminderSettings({ enabled: value, hour, minute: 0 });
      await refreshReviewReminder();
    } catch {
      Alert.alert('Không lưu được cài đặt', 'Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }

  async function chooseHour(value: number): Promise<void> {
    setHour(value);
    setBusy(true);
    try {
      await saveReminderSettings({ enabled, hour: value, minute: 0 });
      await refreshReviewReminder();
    } finally {
      setBusy(false);
    }
  }

  function confirmDeleteLocalData(): void {
    Alert.alert(
      'Xóa toàn bộ dữ liệu trên máy?',
      'Ảnh gốc, ghi chú và lịch ôn sẽ bị xóa vĩnh viễn. Bản đã chủ động chia sẻ lên nhóm không bị xóa bởi thao tác này.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa vĩnh viễn',
          style: 'destructive',
          onPress: () => void runDeleteLocalData()
        }
      ]
    );
  }

  async function runDeleteLocalData(): Promise<void> {
    setBusy(true);
    try {
      await deleteAllLocalData();
      setEnabled(false);
      setHour(20);
      Alert.alert('Đã xóa', 'Dữ liệu cá nhân trên thiết bị đã được xóa.');
    } catch {
      Alert.alert('Không xóa hết dữ liệu', 'Vui lòng đóng ứng dụng, mở lại và thử lần nữa.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: true, title: 'Cài đặt' }} />
      <ScrollView contentContainerStyle={styles.screen}>
        <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text style={styles.title}>Nhắc ôn tập</Text>
            <Text style={styles.description}>Chỉ nhắc khi có ảnh thực sự đến hạn, tối đa một lịch nhắc.</Text>
          </View>
          <Switch value={enabled} disabled={busy} onValueChange={(value) => void toggleReminder(value)} trackColor={{ true: colors.primary }} />
        </View>
        <Text style={styles.label}>Giờ nhắc</Text>
        <View style={styles.hours}>
          {HOURS.map((value) => (
            <Pressable key={value} disabled={busy || !enabled} style={[styles.hour, hour === value && styles.hourActive, !enabled && styles.disabled]} onPress={() => void chooseHour(value)}>
              <Text style={[styles.hourText, hour === value && styles.hourTextActive]}>{value}:00</Text>
            </Pressable>
          ))}
        </View>
        </View>
        <View style={styles.card}>
          <Text style={styles.title}>Quyền riêng tư trong lớp học</Text>
          <Text style={styles.description}>Chỉ chụp khi được giảng viên cho phép. Tránh chụp khuôn mặt, thông tin cá nhân hoặc nội dung nhạy cảm. Ảnh gốc, ghi chú và lịch ôn mặc định chỉ nằm trên thiết bị.</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.title}>Dữ liệu cá nhân</Text>
          <Text style={styles.description}>Xuất metadata và lịch ôn ra JSON, hoặc xóa toàn bộ ảnh gốc cùng dữ liệu học tập trên máy.</Text>
          <View style={styles.dataActions}>
            <Pressable disabled={busy} style={styles.outlineButton} onPress={() => void exportLocalMetadata().catch(() => Alert.alert('Không xuất được dữ liệu', 'Thiết bị không mở được bảng chia sẻ.'))}>
              <Text style={styles.outlineText}>Xuất JSON</Text>
            </Pressable>
            <Pressable disabled={busy} style={styles.dangerButton} onPress={confirmDeleteLocalData}>
              <Text style={styles.dangerText}>Xóa dữ liệu máy</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  screen: { flexGrow: 1, gap: 14, padding: 16, backgroundColor: colors.background },
  card: { gap: 14, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  title: { color: colors.text, fontSize: 18, fontWeight: '900' },
  description: { color: colors.muted, lineHeight: 21, marginTop: 4 },
  label: { color: colors.text, fontWeight: '800' },
  hours: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hour: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 18, borderWidth: 1, borderColor: colors.border },
  hourActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  hourText: { color: colors.text, fontWeight: '700' },
  hourTextActive: { color: '#fff' },
  disabled: { opacity: 0.4 },
  dataActions: { flexDirection: 'row', gap: 10 },
  outlineButton: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.primary },
  outlineText: { color: colors.primary, fontWeight: '800' },
  dangerButton: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.danger },
  dangerText: { color: colors.danger, fontWeight: '800' }
});
