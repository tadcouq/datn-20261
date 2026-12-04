import { DataState } from '@/components/DataState';
import { Icon } from '@/components/ui';
import { useLocalResource } from '@/components/useLocalResource';
import { t, getLocale } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { getProgressSnapshot, type ProgressSnapshot } from '@/db/photo.repository';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

const DAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export default function ProgressScreen() {
  const { language } = useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { data: snapshot, loading, error, reload } = useLocalResource<ProgressSnapshot | undefined>(getProgressSnapshot, undefined);

  const calendar = useMemo(() => buildCalendar(snapshot), [snapshot, language]);

  if (loading || error || !snapshot) {
    return <DataState loading={loading} message={t("Không đọc được dữ liệu tiến độ cục bộ.")} onRetry={() => void reload()} />;
  }

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Stack.Screen options={{ headerShown: true, title: t("Số liệu học tập") }} />
      <View style={styles.hero}>
        <Text style={styles.heroValue}>{snapshot.dueCount}</Text>
        <Text style={styles.heroLabel}>{t("thẻ đang đến hạn")}</Text>
      </View>

      <View style={styles.metrics}>
        <Metric label={t("Đã ôn tuần này")} value={String(snapshot.weeklyReviewCount)} />
        <Metric label={t("Tỉ lệ nhớ")} value={percent(snapshot.weeklyRecallPercent)} />
        <Metric label={t("Tự đánh giá đúng")} value={percent(snapshot.weeklyCalibrationPercent)} />
        <Metric label={t("Chuỗi ngày học")} value={t("{0} ngày", { 0: snapshot.softStreakDays })} />
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>{t("8 tuần gần đây")}</Text>
        <Text style={styles.description}>{t("Ô xanh: ngày có chụp ảnh. Dấu tích: đã ôn hoặc có ghi chú đủ 10 ký tự.")}</Text>
        <View style={styles.dayLabels}>
          {DAY_LABELS.map((label) => <Text key={label} style={styles.dayLabel}>{t(label)}</Text>)}
        </View>
        <View style={styles.calendar}>
          {Array.from({ length: 8 }, (_, week) => <View key={week} style={styles.week}>
          {calendar.slice(week * 7, week * 7 + 7).map((day) => (
            <View
              key={day.localDate}
              accessible
              accessibilityLabel={day.accessibilityLabel}
              style={[styles.day, day.captureCount > 0 && styles.dayCaptured, day.future && styles.dayFuture]}
            >
              <Text style={[styles.dayNumber, day.captureCount > 0 && styles.dayNumberActive]}>{day.day}</Text>
              {day.processed ? <View style={styles.check}><Icon name="checkmark" size={12} color={colors.accent} /></View> : null}
            </View>
          ))}
          </View>)}
        </View>
      </View>

      <Text style={styles.privacy}>{t("Tiến độ, mức chắc chắn và lịch ôn chỉ được lưu trên thiết bị này.")}</Text>
      <Pressable accessibilityRole="button" style={styles.settingsButton} onPress={() => router.push('/settings')}>
        <Text style={styles.settingsText}>{t("Cài đặt")}</Text>
      </Pressable>
    </ScrollView>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{t(label)}</Text>
    </View>
  );
}

function percent(value: number | null): string {
  return value === null ? '—' : `${value}%`;
}

function buildCalendar(snapshot?: ProgressSnapshot) {
  if (!snapshot) return [];
  const values = new Map(snapshot.days.map((day) => [day.localDate, day]));
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 49);
  return Array.from({ length: 56 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const localDate = toLocalDate(date);
    const value = values.get(localDate);
    const future = date > today;
    const captureCount = value?.captureCount ?? 0;
    const processed = Boolean(value?.processed);
    const state = future ? t("chưa tới") : !captureCount ? (processed ? t("đã ôn thẻ") : t("không chụp")) : processed ? t("đã xử lý lại") : t("chưa xử lý lại");
    return {
      localDate,
      day: date.getDate(),
      future,
      captureCount,
      processed,
      accessibilityLabel: t("{0}: {1} ảnh, {2}", { 0: date.toLocaleDateString(getLocale()), 1: captureCount, 2: state })
    };
  });
}

function toLocalDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { padding: 16, gap: 16, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  hero: { alignItems: 'center', padding: 20, borderRadius: 18, backgroundColor: colors.primary },
  heroValue: { color: colors.onPrimary, fontSize: 42, fontWeight: '900' },
  heroLabel: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metric: { width: '48%', flexGrow: 1, minHeight: 94, justifyContent: 'center', padding: 14, borderRadius: 15, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  metricValue: { color: colors.text, fontSize: 24, fontWeight: '900' },
  metricLabel: { color: colors.muted, fontSize: 13, marginTop: 3 },
  card: { gap: 12, padding: 15, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  title: { color: colors.text, fontSize: 19, fontWeight: '900' },
  description: { color: colors.muted, lineHeight: 19 },
  dayLabels: { flexDirection: 'row', gap: 6 },
  dayLabel: { flex: 1, color: colors.muted, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  calendar: { gap: 6 },
  week: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, minWidth: 0, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: colors.background },
  dayCaptured: { backgroundColor: colors.primary },
  dayFuture: { opacity: 0.3 },
  dayNumber: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  dayNumberActive: { color: colors.onPrimary },
  check: { position: 'absolute', right: 2, bottom: 2 },
  privacy: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', paddingHorizontal: 20 },
  settingsButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 13, borderWidth: 1, borderColor: colors.primary },
  settingsText: { color: colors.primary, fontWeight: '800' },
  muted: { color: colors.muted }
});
