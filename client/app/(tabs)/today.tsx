import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { DataState } from '@/components/DataState';
import { Button, Icon, type IconName } from '@/components/ui';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { getDatabase } from '@/db/database';
import { getLocalTodayCounts, getStudyDays } from '@/db/today.repository';
import { getProgressSnapshot, type ProgressSnapshot } from '@/db/photo.repository';
import { listCachedCourses, replaceCourseCache } from '@/db/course.repository';
import { listCourses } from '@/api/courses';
import { listAllCards } from '@/api/cards';
import { listTutorSessions } from '@/api/tutor';
import { nextAction, startChecklist, type ChecklistStep, type NextAction, type StudyDayCount, type TodayCounts } from '@/domain/today';
import { toLocalDate } from '@/domain/progress';
import { loadRemoteCounts } from '@/features/today/load-today';
import { MonthCalendar } from '@/features/today/MonthCalendar';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { font, minTouch, radius, space } from '@/theme/tokens';

type LocalCounts = Omit<TodayCounts, 'draftCards' | 'activeTutor'>;
type RemoteCounts = Pick<TodayCounts, 'draftCards' | 'activeTutor'>;

const CHECKLIST_LABELS: Record<ChecklistStep, string> = {
  course: 'Tạo môn học',
  deck: 'Tải tài liệu (PDF/PPTX)',
  capture: 'Chụp ảnh bài đầu tiên',
  drafts: 'Duyệt thẻ nháp',
  review: 'Ôn lượt đầu tiên'
};

export default function TodayScreen() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [local, setLocal] = useState<LocalCounts | null>(null);
  const [remote, setRemote] = useState<RemoteCounts>({ draftCards: null, activeTutor: null });
  const [snapshot, setSnapshot] = useState<ProgressSnapshot | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [month, setMonth] = useState(() => ({ year: new Date().getFullYear(), month0: new Date().getMonth() }));
  const [studyDays, setStudyDays] = useState<StudyDayCount[]>([]);

  // Each loader keeps only its latest request, so a slow older answer cannot overwrite a newer one.
  const loadRequest = useRef(0);
  const monthRequest = useRef(0);

  const load = useCallback(async () => {
    const request = ++loadRequest.current;
    try {
      const database = await getDatabase();
      const [counts, progress] = await Promise.all([getLocalTodayCounts(database, new Date()), getProgressSnapshot()]);
      if (request !== loadRequest.current) return;
      setLocal(counts);
      setSnapshot(progress);
      setError(false);
    } catch {
      setError(true);
      return;
    }
    // Server counts arrive after the device data; failures leave the screen as it is.
    // The course cache is empty until the Courses tab loads; refresh it so the checklist sees real courses.
    const courses = await listCourses()
      .then(async (list) => { await replaceCourseCache(list); return list; })
      .catch(() => listCachedCourses().catch(() => []));
    const counts = await loadRemoteCounts(courses.map((course) => ({ id: course.id, title: course.title })), {
      listDrafts: () => listAllCards('DRAFT'),
      listTutorSessions: (courseId) => listTutorSessions({ courseId })
    });
    if (request !== loadRequest.current) return;
    setRemote(counts);
    const refreshed = await getLocalTodayCounts(await getDatabase(), new Date()).catch(() => null);
    if (refreshed && request === loadRequest.current) setLocal(refreshed);
  }, []);

  const loadMonth = useCallback(async () => {
    const first = toLocalDate(new Date(month.year, month.month0, 1, 12));
    const last = toLocalDate(new Date(month.year, month.month0 + 1, 0, 12));
    const request = ++monthRequest.current;
    const days = await getStudyDays(await getDatabase(), first, last).catch(() => []);
    if (request === monthRequest.current) setStudyDays(days);
  }, [month]);
  const loadMonthRef = useRef(loadMonth);
  loadMonthRef.current = loadMonth;

  // Focus refreshes everything; changing month only reloads the calendar.
  useFocusEffect(useCallback(() => {
    void load();
    void loadMonthRef.current();
  }, [load]));
  useEffect(() => { void loadMonth(); }, [loadMonth]);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([load(), loadMonth()]);
    setRefreshing(false);
  };

  if (error || !local || !snapshot) {
    return <DataState loading={!error} message={t("Không đọc được dữ liệu trên máy.")} onRetry={() => void load()} />;
  }

  const counts: TodayCounts = { ...local, ...remote };
  const action = describeAction(nextAction(counts));
  const steps = startChecklist(counts);
  const doneSteps = steps.filter((step) => step.done).length;

  return (
    <ScrollView contentContainerStyle={styles.screen} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}>
      <View style={styles.next}>
        <Text style={styles.eyebrow}>{t("Việc tiếp theo")}</Text>
        <View style={styles.nextRow}>
          <Icon name={action.icon} size={28} color={colors.onPrimary} />
          <View style={styles.flex}>
            <Text style={styles.nextTitle}>{action.title}</Text>
            <Text style={styles.nextBody}>{action.body}</Text>
          </View>
        </View>
        <Button label={action.button} variant="outline" onPress={() => router.push(action.href as never)} style={styles.nextButton} />
      </View>

      {doneSteps < steps.length ? (
        <View style={styles.card}>
          <Text style={styles.title} accessibilityRole="header">{t("Bắt đầu ({0}/{1})", { 0: doneSteps, 1: steps.length })}</Text>
          {steps.map(({ step, done }) => (
            <Pressable
              key={step}
              accessibilityRole="button"
              accessibilityState={{ checked: done }}
              accessibilityLabel={`${t(CHECKLIST_LABELS[step])}: ${done ? t("đã xong") : t("chưa xong")}`}
              onPress={() => router.push(stepHref(step) as never)}
              style={styles.step}
            >
              <Icon name={done ? 'checkmark.circle.fill' : 'circle'} size={22} color={done ? colors.primary : colors.muted} />
              <Text style={[styles.stepText, done && styles.stepDone]}>{t(CHECKLIST_LABELS[step])}</Text>
              <Icon name="chevron.right" size={14} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      ) : null}

      <MonthCalendar
        year={month.year}
        month0={month.month0}
        days={studyDays}
        onChangeMonth={(delta) => setMonth(({ year, month0 }) => {
          const next = new Date(year, month0 + delta, 1);
          return { year: next.getFullYear(), month0: next.getMonth() };
        })}
      />

      <View style={styles.metrics}>
        <Metric value={String(local.dueCards)} label={t("Thẻ đến hạn")} hint={t("Cần ôn hôm nay")} />
        <Metric value={String(snapshot.weeklyReviewCount)} label={t("Đã ôn tuần này")} hint={t("Tính từ thứ Hai")} />
        <Metric value={snapshot.weeklyRecallPercent === null ? '—' : `${snapshot.weeklyRecallPercent}%`} label={t("Tỉ lệ nhớ")} hint={t("Thẻ bạn nhớ được trong tuần")} />
        <Metric value={t("{0} ngày", { 0: snapshot.softStreakDays })} label={t("Chuỗi ngày học")} hint={t("Nghỉ 1 ngày vẫn giữ chuỗi")} />
      </View>
      <Button label={t("Xem thêm số liệu")} variant="ghost" icon="chart.bar" onPress={() => router.push('/performance' as never)} />
    </ScrollView>
  );
}

function Metric({ value, label, hint }: { value: string; label: string; hint: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.metric} accessible accessibilityLabel={`${label}: ${value}. ${hint}`}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricHint}>{hint}</Text>
    </View>
  );
}

function describeAction(action: NextAction): { icon: IconName; title: string; body: string; button: string; href: string } {
  switch (action.kind) {
    case 'review':
      return { icon: 'arrow.clockwise.circle.fill', title: t("{0} thẻ đến hạn ôn", { 0: action.count }), body: t("Khoảng {0} phút", { 0: action.minutes }), button: t("Ôn ngay"), href: '/(tabs)/review' };
    case 'drafts':
      return { icon: 'rectangle.stack.fill', title: t("{0} thẻ nháp chờ duyệt", { 0: action.count }), body: t("Giữ thẻ đúng, bỏ thẻ sai trước khi ôn"), button: t("Duyệt thẻ"), href: '/(tabs)/cards' };
    case 'confirm':
      return { icon: 'photo.fill', title: t("{0} ảnh chưa gắn slide", { 0: action.count }), body: t("Chọn slide khớp với ảnh, hoặc chọn không gắn"), button: t("Xem ảnh"), href: '/(tabs)/capture' };
    case 'createCourse':
      return { icon: 'books.vertical.fill', title: t("Tạo môn học đầu tiên"), body: t("Tài liệu, ảnh chụp và thẻ ôn đều nằm trong một môn"), button: t("Tạo môn"), href: '/courses/new' };
    case 'upload':
      return { icon: 'doc.fill', title: t("Môn {0} chưa có tài liệu", { 0: action.courseTitle }), body: t("Tải PDF hoặc PPTX để AI tạo thẻ từ slide"), button: t("Mở môn"), href: `/courses/${action.courseId}` };
    case 'tutor':
      return { icon: 'graduationcap.fill', title: t("Buổi gia sư môn {0} đang dở", { 0: action.courseTitle }), body: t("Học tiếp từ chỗ bạn dừng"), button: t("Học tiếp"), href: `/tutor/${action.sessionId}` };
    case 'capture':
      return { icon: 'camera.fill', title: t("Hôm nay chưa có việc gấp"), body: t("Chụp bài giảng hôm nay để có thẻ ôn mới"), button: t("Chụp bài"), href: '/(tabs)/capture' };
  }
}

function stepHref(step: ChecklistStep): string {
  if (step === 'course' || step === 'deck') return '/(tabs)/courses';
  if (step === 'capture') return '/(tabs)/capture';
  if (step === 'drafts') return '/(tabs)/cards';
  return '/(tabs)/review';
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { padding: space.lg, gap: space.lg, backgroundColor: colors.background },
  flex: { flex: 1 },
  next: { gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.primary },
  eyebrow: { color: colors.onPrimary, fontSize: font.caption, fontWeight: '700', opacity: 0.85 },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  nextTitle: { color: colors.onPrimary, fontSize: font.title, fontWeight: '800' },
  nextBody: { color: colors.onPrimary, fontSize: font.body, marginTop: 2 },
  nextButton: { backgroundColor: colors.surface, borderColor: colors.surface },
  card: { gap: space.xs, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  title: { color: colors.text, fontSize: font.body, fontWeight: '800', marginBottom: space.xs },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: minTouch },
  stepText: { flex: 1, color: colors.text, fontSize: font.body },
  stepDone: { color: colors.muted, textDecorationLine: 'line-through' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  metric: { width: '48%', flexGrow: 1, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  metricValue: { color: colors.text, fontSize: font.title, fontWeight: '800' },
  metricLabel: { color: colors.text, fontSize: font.caption, fontWeight: '700', marginTop: 2 },
  metricHint: { color: colors.muted, fontSize: font.caption, marginTop: 2 }
});
