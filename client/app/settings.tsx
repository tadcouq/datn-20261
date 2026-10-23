import { DataState } from '@/components/DataState';
import { Alert } from '@/platform/alert';
import { t, getLocale } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { SettingsBackButton } from '@/components/SettingsBackButton';
import { TimeSettings } from '@/components/TimeSettings';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getReviewIntervals, saveReviewIntervals } from '@/settings/review-settings';
import { Stack, useRouter } from 'expo-router';
import {
  getReminderSettings,
  getReminderPermissionGranted,
  supportsReviewNotifications,
  refreshReviewReminder,
  requestReminderPermission,
  saveReminderSettings
} from '@/reminders/review-reminder';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { deleteAllLocalData, exportLocalMetadata } from '@/privacy/local-data';

export default function SettingsScreen() {
  const { language, setLanguage } = useLanguage();
  const [languageBusy, setLanguageBusy] = useState(false);
  const { colors, mode, setMode } = useAppTheme();
  const [themeBusy, setThemeBusy] = useState(false);
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [enabled, setEnabled] = useState(false);
  const [time, setTime] = useState('20:00');
  const [repeatDays, setRepeatDays] = useState('1');
  const [intervals, setIntervals] = useState('1, 3, 7, 14');
  const [permission, setPermission] = useState('Đang kiểm tra');
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const loadGeneration = useRef(0);

  const loadSettings = useCallback(async () => {
    const generation = ++loadGeneration.current;
    setBusy(true);
    setLoadError(false);
    try {
      const [settings, days, granted] = await Promise.all([
        getReminderSettings(), getReviewIntervals(), getReminderPermissionGranted()
      ]);
      if (generation !== loadGeneration.current) return;
      setEnabled(settings.enabled);
      setTime(`${String(settings.hour).padStart(2, '0')}:${String(settings.minute).padStart(2, '0')}`);
      setRepeatDays(String(settings.repeatDays ?? 1));
      setIntervals(days.join(', '));
      setPermission(granted ? "Đã cấp quyền" : "Chưa cấp quyền");
      setLoaded(true);
    } catch {
      if (generation === loadGeneration.current) setLoadError(true);
    } finally {
      if (generation === loadGeneration.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
    return () => { loadGeneration.current++; };
  }, [loadSettings]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getReminderPermissionGranted().then((permission) => {
        setPermission(permission ? "Đã cấp quyền" : "Chưa cấp quyền");
      }).catch(() => setPermission('Không đọc được quyền'));
    });
    return () => subscription.remove();
  }, []);

  async function askPermission() {
    setBusy(true);
    try {
      const granted = await requestReminderPermission();
      setPermission(granted ? "Đã cấp quyền" : "Chưa cấp quyền");
      if (granted) await refreshReviewReminder();
      else Alert.alert(t("Chưa có quyền thông báo"), t("Nếu đã từ chối, hãy bật thông báo trong cài đặt hệ điều hành."), [
        { text: t("Để sau"), style: 'cancel' }, { text: t("Mở cài đặt"), onPress: () => void Linking.openSettings() }
      ]);
    } catch { Alert.alert(t("Không xin được quyền"), t("Vui lòng thử lại.")); }
    finally { setBusy(false); }
  }

  async function saveSchedule(): Promise<void> {
    setBusy(true);
    try {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(t("Nhập giờ theo dạng HH:mm, từ 00:00 đến 23:59."));
      if (!/^[1-7]$/.test(repeatDays)) throw new Error(t("Nhắc lại sau từ 1 đến 7 ngày."));
      const [hour, minute] = time.split(':').map(Number);
      if (supportsReviewNotifications && enabled && !(await requestReminderPermission())) {
        setPermission('Chưa cấp quyền');
        Alert.alert(t("Chưa có quyền thông báo"), t("Cấp quyền trong cài đặt hệ điều hành rồi lưu lại."), [
          { text: t("Để sau"), style: 'cancel' },
          { text: t("Mở cài đặt"), onPress: () => void Linking.openSettings() }
        ]);
        return;
      }
      await saveReviewIntervals(intervals);
      await saveReminderSettings({ enabled, hour: hour!, minute: minute!, repeatDays: Number(repeatDays) });
      const next = await refreshReviewReminder();
      const granted = await getReminderPermissionGranted();
      setPermission(granted ? "Đã cấp quyền" : "Chưa cấp quyền");
      Alert.alert(t("Đã lưu lịch ôn"), next ? t("Lần nhắc tiếp theo: {0}", { 0: next.toLocaleString(getLocale()) }) : t("Chưa đặt thông báo: đang tắt nhắc, chưa có quyền hoặc chưa có ảnh."));
    } catch (error) {
      Alert.alert(t("Chưa hoàn tất lưu/đặt lịch"), error instanceof Error ? t(error.message) : t("Vui lòng thử lại."));
    } finally { setBusy(false); }
  }

  function confirmDeleteLocalData(): void {
    Alert.alert(
      t("Xóa toàn bộ dữ liệu trên máy?"),
      t("Ảnh gốc, ghi chú và lịch ôn sẽ bị xóa vĩnh viễn. Bản đã chủ động chia sẻ lên nhóm không bị xóa bởi thao tác này."),
      [
        { text: t("Hủy"), style: 'cancel' },
        {
          text: t("Xóa vĩnh viễn"),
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
      setTime('20:00');
      setRepeatDays('1');
      setIntervals('1, 3, 7, 14');
      Alert.alert(t("Đã xóa"), t("Dữ liệu cá nhân trên thiết bị đã được xóa."));
    } catch {
      Alert.alert(t("Không xóa hết dữ liệu"), t("Vui lòng đóng ứng dụng, mở lại và thử lần nữa."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: true, title: t("Cài đặt"), headerBackVisible: false, headerLeft: () => <SettingsBackButton fallback="/(tabs)/capture" /> }} />
      {!loaded ? <DataState loading={!loadError} message={t("Không đọc được cài đặt")} onRetry={() => void loadSettings()} /> : <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.screen}>
        <View style={styles.card}>
          <Text style={styles.title}>{t('Ngôn ngữ')}</Text>
          <View style={styles.themeOptions}>
            {(['vi', 'en'] as const).map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: language === value }} disabled={languageBusy} style={[styles.themeOption, language === value && { borderColor: colors.primary, backgroundColor: colors.background }]} onPress={() => {
              setLanguageBusy(true);
              void setLanguage(value).catch((error) => Alert.alert(t('Chưa hoàn tất'), error instanceof Error ? t(error.message) : t('Vui lòng thử lại.'))).finally(() => setLanguageBusy(false));
            }}><Text style={{ color: language === value ? colors.primary : colors.text }}>{value === 'vi' ? 'Tiếng Việt' : 'English'}</Text></Pressable>)}
          </View>
        </View>
        <View style={styles.card}>
          <Text style={styles.title}>{t("Giao diện")}</Text>
          <View style={styles.themeOptions}>
            {(['system', 'light', 'dark'] as const).map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: mode === value }} disabled={themeBusy} style={[styles.themeOption, mode === value && { borderColor: colors.primary, backgroundColor: colors.background }]} onPress={() => {
              setThemeBusy(true);
              void setMode(value).catch(() => Alert.alert(t("Không lưu được giao diện"), t("Vui lòng thử lại."))).finally(() => setThemeBusy(false));
            }}><Text style={{ color: mode === value ? colors.primary : colors.text }}>{value === 'system' ? t("Hệ thống") : value === 'dark' ? t("Tối") : t("Sáng")}</Text></Pressable>)}
          </View>
        </View>
        <View style={styles.card}>
          <Text style={styles.title}>{t("Lịch ôn và thông báo")}</Text>
          <Text style={styles.label}>{t("Khoảng cách ôn lại nội dung (ngày)")}</Text>
          <TextInput accessibilityLabel={t("Bốn khoảng cách ôn tập")} editable={!busy && loaded} style={styles.input} value={intervals} onChangeText={setIntervals} placeholder="1, 3, 7, 14" />
          <Text style={styles.description}>{t("Bốn mốc tăng dần. Áp dụng cho ảnh mới và lần đánh giá tiếp theo; hạn ôn hiện tại giữ nguyên. Quên hoặc nhớ mờ dùng mốc đầu; nhớ rõ chuyển sang mốc kế tiếp.")}</Text>
          <View style={styles.row}>
            <Text style={[styles.label, styles.flex]}>{t("Bật nhắc ôn tập")}</Text>
            <Switch accessibilityLabel={t("Bật nhắc ôn tập")} value={enabled} disabled={busy || !loaded || !supportsReviewNotifications} onValueChange={setEnabled} trackColor={{ true: colors.primary }} />
          </View>
          <Text style={styles.description}>{t("Quyền thông báo: {0}", { 0: t(permission) })}</Text>
          {supportsReviewNotifications && permission !== 'Đã cấp quyền' && <Pressable accessibilityRole="button" disabled={busy} style={styles.outlineButton} onPress={() => void askPermission()}><Text style={styles.outlineText}>{t("Cấp quyền thông báo")}</Text></Pressable>}
          {supportsReviewNotifications ? <Pressable accessibilityRole="button" style={styles.outlineButton} onPress={() => void Linking.openSettings()}><Text style={styles.outlineText}>{t("Mở quyền thông báo")}</Text></Pressable> : <Text style={styles.description}>{t("Nhắc ôn khi đóng ứng dụng chỉ hỗ trợ trên iOS và Android. Bạn vẫn có thể chỉnh khoảng cách ôn trên web.")}</Text>}
          <Text style={styles.label}>{t("Giờ nhắc hằng ngày (HH:mm)")}</Text>
          <TextInput accessibilityLabel={t("Giờ nhắc HH:mm")} editable={!busy && loaded} style={styles.input} value={time} onChangeText={setTime} placeholder="20:00" maxLength={5} />
          <Text style={styles.label}>{t("Nếu chưa ôn, nhắc lại sau (ngày)")}</Text>
          <TextInput accessibilityLabel={t("Số ngày nhắc lại")} editable={!busy && loaded} style={styles.input} value={repeatDays} onChangeText={setRepeatDays} keyboardType="number-pad" maxLength={1} />
          <Text style={styles.description}>{t("Từ 1–7 ngày, không thay đổi hạn ôn. Đặt trước tối đa 7 lần nhắc khi có ảnh, làm mới khi mở ứng dụng hoặc ôn bài. Giờ theo múi giờ thiết bị lúc đặt lịch; mở lại app sau khi đổi múi giờ để cập nhật.")}</Text>
          <Pressable accessibilityRole="button" disabled={busy || !loaded} style={styles.outlineButton} onPress={() => void saveSchedule()}><Text style={styles.outlineText}>{busy ? t("Đang xử lý…") : t("Lưu lịch ôn")}</Text></Pressable>
        </View>
        <TimeSettings />
        <View style={styles.card}>
          <Text style={styles.title}>{t("Dữ liệu cá nhân")}</Text>
          <Text style={styles.description}>{t("Xuất metadata và lịch ôn ra JSON, hoặc xóa toàn bộ ảnh gốc cùng dữ liệu học tập trên máy.")}</Text>
          <View style={styles.dataActions}>
            <Pressable accessibilityRole="button" disabled={busy} style={styles.outlineButton} onPress={() => void exportLocalMetadata().catch(() => Alert.alert(t("Không xuất được dữ liệu"), t("Thiết bị không mở được bảng chia sẻ.")))}>
              <Text style={styles.outlineText}>{t("Xuất JSON")}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} style={styles.dangerButton} onPress={confirmDeleteLocalData}>
              <Text style={styles.dangerText}>{t("Xóa dữ liệu máy")}</Text>
            </Pressable>
          </View>
        </View>
        <Pressable accessibilityRole="button" style={[styles.card, styles.row]} onPress={() => router.push('/developer-settings')}>
          <View style={styles.flex}>
            <Text style={styles.label}>Dev mode</Text>
            <Text style={styles.description}>{t("Máy chủ và kiểm tra kết nối")}</Text>
          </View>
          <Text style={styles.outlineText}>›</Text>
        </Pressable>
      </ScrollView>}
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  themeOptions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  themeOption: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  safeArea: { flex: 1, backgroundColor: colors.background },
  screen: { width: '100%', maxWidth: 860, alignSelf: 'center', flexGrow: 1, gap: 14, padding: 16, backgroundColor: colors.background },
  card: { gap: 14, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  title: { color: colors.text, fontSize: 18, fontWeight: '900' },
  description: { color: colors.muted, lineHeight: 21, marginTop: 4 },
  label: { color: colors.text, fontWeight: '800' },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, color: colors.text },
  dataActions: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  outlineButton: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.primary },
  outlineText: { color: colors.primary, fontWeight: '800' },
  dangerButton: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.danger },
  dangerText: { color: colors.danger, fontWeight: '800' }
});
