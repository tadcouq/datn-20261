import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/ui';
import { getLocale, t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { buildMonthGrid, type StudyDayCount } from '@/domain/today';
import { toLocalDate } from '@/domain/progress';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { font, minTouch, radius, space } from '@/theme/tokens';

const DAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export function MonthCalendar({ year, month0, days, onChangeMonth }: {
  year: number;
  month0: number;
  days: StudyDayCount[];
  onChangeMonth: (delta: -1 | 1) => void;
}) {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const today = toLocalDate(new Date());
  const grid = useMemo(() => buildMonthGrid(year, month0, days, today), [year, month0, days, today]);
  const studied = grid.flat().filter((cell) => cell.studied).length;
  const monthLabel = new Date(year, month0, 1).toLocaleDateString(getLocale(), { month: 'long', year: 'numeric' });
  const isCurrentMonth = today.startsWith(`${year}-${String(month0 + 1).padStart(2, '0')}`);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("Tháng trước")} onPress={() => onChangeMonth(-1)} style={styles.navButton}>
          <Icon name="chevron.left" size={20} color={colors.primary} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.title} accessibilityRole="header">{monthLabel}</Text>
          <Text style={styles.caption}>{t("{0} ngày có học", { 0: studied })}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("Tháng sau")}
          accessibilityState={{ disabled: isCurrentMonth }}
          disabled={isCurrentMonth}
          onPress={() => onChangeMonth(1)}
          style={[styles.navButton, isCurrentMonth && styles.disabled]}
        >
          <Icon name="chevron.right" size={20} color={colors.primary} />
        </Pressable>
      </View>
      <View style={styles.row}>
        {DAY_LABELS.map((label) => <Text key={label} style={styles.dayLabel}>{t(label)}</Text>)}
      </View>
      {grid.map((week, index) => (
        <View key={index} style={styles.row}>
          {week.map((cell, cellIndex) => cell.localDate ? (
            <View
              key={cell.localDate}
              accessible
              accessibilityLabel={t("{0}: {1} lượt ôn, {2} ảnh", {
                0: new Date(`${cell.localDate}T12:00:00`).toLocaleDateString(getLocale()),
                1: cell.reviews,
                2: cell.captures
              })}
              style={[styles.day, cell.studied && styles.dayStudied, cell.isToday && styles.dayToday, cell.future && styles.dayFuture]}
            >
              <Text style={[styles.dayNumber, cell.studied && styles.dayNumberStudied]}>{cell.day}</Text>
              {cell.studied ? <View style={styles.dot} /> : null}
            </View>
          ) : <View key={`blank-${cellIndex}`} style={styles.blank} />)}
        </View>
      ))}
      <View style={styles.legend}>
        <View style={[styles.legendSwatch, styles.dayStudied]}><View style={styles.dot} /></View>
        <Text style={styles.caption}>{t("Ngày có ôn thẻ hoặc chụp bài")}</Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: { gap: space.sm, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  headerText: { flex: 1, alignItems: 'center' },
  title: { color: colors.text, fontSize: font.body, fontWeight: '800', textTransform: 'capitalize' },
  caption: { color: colors.muted, fontSize: font.caption },
  navButton: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  disabled: { opacity: 0.3 },
  row: { flexDirection: 'row', gap: space.xs },
  dayLabel: { flex: 1, color: colors.muted, fontSize: font.caption, fontWeight: '700', textAlign: 'center' },
  blank: { flex: 1, aspectRatio: 1 },
  day: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: colors.background },
  dayStudied: { backgroundColor: colors.primary },
  dayToday: { borderWidth: 2, borderColor: colors.accent },
  dayFuture: { opacity: 0.35 },
  dayNumber: { color: colors.text, fontSize: font.caption, fontWeight: '600' },
  dayNumberStudied: { color: colors.onPrimary, fontWeight: '800' },
  dot: { position: 'absolute', bottom: 4, width: 4, height: 4, borderRadius: 2, backgroundColor: colors.onPrimary },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  legendSwatch: { width: 18, height: 18, borderRadius: 5, alignItems: 'center', justifyContent: 'center' }
});
