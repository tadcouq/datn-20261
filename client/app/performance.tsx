import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { listTutorSessions } from '@/api/tutor';
import { DataState } from '@/components/DataState';
import { getDatabase } from '@/db/database';
import { getPerformanceCards, getPerformanceReviews } from '@/db/performance.repository';
import { courseOptions, examSummary, type CourseOption } from '@/domain/exam';
import { forgottenCards, masterySplit, tutorSummary, weeklyRecall, type PerfReview } from '@/domain/performance';
import { calculateCalibrationPercent } from '@/domain/progress';
import { getLocale, t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { font, minTouch, radius, space } from '@/theme/tokens';

type Cards = Awaited<ReturnType<typeof getPerformanceCards>>;
type Tutor = ReturnType<typeof tutorSummary> | 'offline' | null;

const HISTORY_DAYS = 70; // eight weeks plus the current one

export default function PerformanceScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const params = useLocalSearchParams<{ courseId?: string }>();
  const [courseId, setCourseId] = useState<string | null>(params.courseId ?? null);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [cards, setCards] = useState<Cards | null>(null);
  const [reviews, setReviews] = useState<PerfReview[]>([]);
  const [tutor, setTutor] = useState<Tutor>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      const database = await getDatabase();
      const since = new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString();
      const [all, scoped, history] = await Promise.all([
        getPerformanceCards(database),
        getPerformanceCards(database, courseId ?? undefined),
        getPerformanceReviews(database, since, courseId ?? undefined)
      ]);
      setCourses(courseOptions(all));
      setCards(scoped);
      setReviews(history);
      setError(false);
    } catch {
      setError(true);
    }
    setTutor(null);
    // The tutor's history lives on the server; offline just hides that block.
    if (courseId) setTutor(await listTutorSessions({ courseId }).then(tutorSummary).catch(() => 'offline' as const));
  }, [courseId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (error || !cards) return <DataState loading={!error} message={t('Không đọc được dữ liệu trên máy.')} onRetry={() => void load()} />;

  const now = new Date();
  const mastery = masterySplit(cards);
  const weeks = weeklyRecall(reviews, now);
  const thisWeek = weeks.at(-1)!;
  const calibration = calculateCalibrationPercent(reviews.filter((item) => item.reviewedAt >= new Date(now.getTime() - 7 * 86_400_000).toISOString()).map((item) => ({ confidence: item.confidence, rating: item.grade })));
  const forgotten = forgottenCards(reviews, now);
  const course = courses.find((item) => item.id === courseId) ?? null;
  const exam = course?.examDate ? examSummary(cards, course.examDate, now) : null;

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Stack.Screen options={{ headerShown: true, title: t('Hiệu suất học') }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityRole="tablist">
        <Chip label={t('Tất cả')} selected={!courseId} onPress={() => setCourseId(null)} />
        {courses.map((item) => <Chip key={item.id} label={item.title} selected={courseId === item.id} onPress={() => setCourseId(item.id)} />)}
      </ScrollView>

      <Section title={t('Độ thuộc')}>
        {mastery.total ? <>
          <View style={styles.bar} accessible accessibilityLabel={t('{0} thẻ vững, {1} đang học, {2} mới', { 0: mastery.steady, 1: mastery.learning, 2: mastery.new })}>
            <View style={[styles.barPart, styles.steady, { flex: mastery.steady }]} />
            <View style={[styles.barPart, styles.learning, { flex: mastery.learning }]} />
            <View style={[styles.barPart, styles.fresh, { flex: mastery.new }]} />
          </View>
          <View style={styles.legendRow}>
            <Legend style={styles.steady} label={t('Vững {0}', { 0: mastery.steady })} />
            <Legend style={styles.learning} label={t('Đang học {0}', { 0: mastery.learning })} />
            <Legend style={styles.fresh} label={t('Mới {0}', { 0: mastery.new })} />
          </View>
          <Text style={styles.note}>{t('Vững: đã nhớ ít nhất hai lần liền, khoảng ôn từ 7 ngày.')}</Text>
        </> : <Text style={styles.note}>{t('Chưa có thẻ đã duyệt.')}</Text>}
        {exam ? <Text style={styles.body}>{exam.daysLeft >= 0
          ? t('Thi sau {0} ngày · {1}/{2} thẻ chưa vững', { 0: exam.daysLeft, 1: exam.shaky, 2: exam.total })
          : t('Đã qua ngày thi')}</Text> : null}
      </Section>

      <Section title={t('Tỉ lệ nhớ 8 tuần')}>
        <View style={styles.chart}>
          {weeks.map((week) => (
            <View key={week.weekStart} style={styles.column} accessible
              accessibilityLabel={week.percent === null
                ? t('Tuần từ {0}: không ôn', { 0: formatDay(week.weekStart) })
                : t('Tuần từ {0}: nhớ {1}% trong {2} lượt', { 0: formatDay(week.weekStart), 1: week.percent, 2: week.total })}>
              <Text style={styles.columnValue}>{week.percent === null ? '—' : `${week.percent}`}</Text>
              <View style={styles.columnTrack}>
                <View style={[styles.columnFill, { height: `${week.percent ?? 0}%` }]} />
              </View>
              <Text style={styles.columnLabel}>{formatDay(week.weekStart)}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.body}>{t('Tuần này: {0} lượt ôn · tự đánh giá đúng {1}', { 0: thisWeek.total, 1: calibration === null ? '—' : `${calibration}%` })}</Text>
        <Text style={styles.note}>{t('Tự đánh giá đúng: mức chắc chắn bạn chọn khớp với việc nhớ hay quên.')}</Text>
      </Section>

      <Section title={t('Hay quên (30 ngày)')}>
        {forgotten.length ? forgotten.map((item) => (
          <View key={item.cardId} style={styles.row}>
            <View style={styles.flex}>
              <Text style={styles.body} numberOfLines={2}>{item.front}</Text>
              {!courseId ? <Text style={styles.note}>{item.courseTitle}</Text> : null}
            </View>
            <Text style={styles.count}>{t('quên {0} lần', { 0: item.forgot })}</Text>
          </View>
        )) : <Text style={styles.note}>{t('Không có thẻ nào bị quên gần đây.')}</Text>}
      </Section>

      {courseId ? (
        <Section title={t('Gia sư')}>
          {tutor === null ? <Text style={styles.note}>{t('Đang tải…')}</Text>
            : tutor === 'offline' ? <Text style={styles.note}>{t('Không tải được lịch sử gia sư từ máy chủ.')}</Text>
            : tutor.sessions === 0 ? <Text style={styles.note}>{t('Chưa có buổi gia sư cho môn này.')}</Text>
            : <>
              <Text style={styles.body}>{t('{0} buổi · mức hiểu: {1}', { 0: tutor.sessions, 1: tutor.understanding.length ? tutor.understanding.map((value) => `${value}/5`).join(' → ') : '—' })}</Text>
              {tutor.roadmapPercent !== null ? <Text style={styles.body}>{t('Lộ trình gần nhất: đã kiểm tra {0}%', { 0: tutor.roadmapPercent })}</Text> : null}
              {tutor.weaknesses.length ? <Text style={styles.body}>{t('Cần ôn: {0}', { 0: tutor.weaknesses.join(', ') })}</Text> : null}
            </>}
        </Section>
      ) : null}

      <Text style={styles.privacy}>{t('Số liệu ôn tính trên máy này; phần gia sư lấy từ máy chủ.')}</Text>
    </ScrollView>
  );
}

function formatDay(localDate: string): string {
  return new Date(`${localDate}T12:00:00`).toLocaleDateString(getLocale(), { day: 'numeric', month: 'numeric' });
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.section}>
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      {children}
    </View>
  );
}

function Legend({ style, label }: { style: object; label: string }) {
  const styles = useThemedStyles(createStyles);
  return <View style={styles.legend}><View style={[styles.swatch, style]} /><Text style={styles.note}>{label}</Text></View>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { padding: space.lg, gap: space.lg, backgroundColor: colors.background },
  flex: { flex: 1 },
  chips: { gap: space.sm },
  chip: { minHeight: minTouch, justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { color: colors.text, fontSize: font.body, fontWeight: '600' },
  chipTextSelected: { color: colors.onPrimary },
  section: { gap: space.sm, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  title: { color: colors.text, fontSize: font.title, fontWeight: '800' },
  body: { color: colors.text, fontSize: font.body, lineHeight: 22 },
  note: { color: colors.muted, fontSize: font.caption, lineHeight: 18 },
  bar: { flexDirection: 'row', height: 16, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.background },
  barPart: { height: '100%' },
  steady: { backgroundColor: colors.primary },
  learning: { backgroundColor: colors.accent },
  fresh: { backgroundColor: colors.border },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xs },
  column: { flex: 1, alignItems: 'center', gap: space.xs },
  columnValue: { color: colors.muted, fontSize: font.caption },
  columnTrack: { width: '100%', height: 96, justifyContent: 'flex-end', borderRadius: radius.sm, backgroundColor: colors.background, overflow: 'hidden' },
  columnFill: { width: '100%', backgroundColor: colors.primary },
  columnLabel: { color: colors.muted, fontSize: font.caption },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: minTouch },
  count: { color: colors.danger, fontSize: font.caption, fontWeight: '700' },
  privacy: { color: colors.muted, fontSize: font.caption, textAlign: 'center' }
});
