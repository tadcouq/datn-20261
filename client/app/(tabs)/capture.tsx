import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { listCourses, type CourseDetail } from '@/api/courses';
import { getSession } from '@/auth/session';
import { EmptyState, Icon } from '@/components/ui';
import { getCachedCourse, listCachedCourses, replaceCourseCache } from '@/db/course.repository';
import { getSetting } from '@/db/settings.repository';
import { CourseCapture } from '@/features/capture/CourseCapture';
import {
  captureCourses,
  captureTargetLabel,
  captureWeekId,
  chooseCaptureTarget,
  type CaptureTarget
} from '@/features/capture/capture-target';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { LAST_CAPTURE_COURSE_KEY, LAST_CAPTURE_WEEK_KEY } from '@/queue/capture-queue';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

/** Every capture belongs to a FULL or PHOTO_NOTES course; the tab opens the camera for the last one used. */
export default function CaptureScreen() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const generation = useRef(0);
  const [courses, setCourses] = useState<CourseDetail[] | null>(null);
  const [target, setTarget] = useState<CaptureTarget | null>(null);
  const [picking, setPicking] = useState(false);

  const load = useCallback(async () => {
    const current = ++generation.current;
    const [lastCourseId, lastWeekId] = await Promise.all([
      getSetting(LAST_CAPTURE_COURSE_KEY).catch(() => null),
      getSetting(LAST_CAPTURE_WEEK_KEY).catch(() => null)
    ]);
    const apply = (next: CourseDetail[]) => {
      if (current !== generation.current) return;
      const eligible = captureCourses(next);
      setCourses(eligible);
      // Keep a target picked on this screen while it is still valid; otherwise reopen the last one used.
      setTarget((previous) => previous && eligible.some((course) => course.id === previous.courseId &&
        course.weeks.some((week) => week.id === previous.weekId))
        ? previous
        : chooseCaptureTarget(eligible, { courseId: lastCourseId, weekId: lastWeekId }));
    };
    // The course list cache has no weeks; offline, only courses opened before (weeks cached) are offered.
    const cached = await listCachedCourses()
      .then(async (rows) => (await Promise.all(rows.map((row) => getCachedCourse(row.id)))).filter((course) => course !== null))
      .catch((): CourseDetail[] => []);
    apply(cached);
    try {
      if (!await getSession()) return;
      const remote = await listCourses();
      await replaceCourseCache(remote);
      apply(remote);
    } catch {
      // Offline: keep the cached courses.
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { generation.current++; };
  }, [load]));

  if (courses === null) return <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>;

  const course = target ? courses.find((item) => item.id === target.courseId) : undefined;
  if (!courses.length || !target || !course) {
    return <EmptyState
      icon="books.vertical"
      title={t('Tạo môn học để bắt đầu chụp')}
      message={t('Mỗi ảnh chụp thuộc một môn học loại Đầy đủ hoặc Ảnh chụp phụ trợ. Môn Gia sư tự do không có ảnh chụp.')}
      action={{ label: t('Tạo môn học'), icon: 'plus', onPress: () => router.push('/(tabs)/courses') }}
    />;
  }

  if (picking) {
    return <ScrollView contentContainerStyle={styles.picker}>
      <Text style={styles.title}>{t('Chụp vào môn nào?')}</Text>
      {courses.map((item) => {
        const selected = item.id === course.id;
        return <View key={item.id} style={[styles.courseCard, selected && styles.courseSelected]}>
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => {
              if (selected) return;
              const weekId = captureWeekId(item);
              if (weekId) setTarget({ courseId: item.id, weekId });
            }}
          >
            <Text style={styles.courseName}>{item.title}</Text>
            <Text style={styles.caption}>{item.mode === 'PHOTO_NOTES' ? t('Ảnh chụp phụ trợ') : t('Đầy đủ')}</Text>
          </Pressable>
          {selected && item.mode === 'FULL' ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.weekRow}>
            {item.weeks.map((week) => <Pressable
              key={week.id}
              accessibilityRole="button"
              accessibilityState={{ selected: week.id === target.weekId }}
              onPress={() => setTarget({ courseId: item.id, weekId: week.id })}
              style={[styles.weekChip, week.id === target.weekId && styles.weekChipSelected]}
            >
              <Text style={[styles.weekText, week.id === target.weekId && styles.weekTextSelected]}>{week.title}</Text>
            </Pressable>)}
          </ScrollView> : null}
        </View>;
      })}
      <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={() => setPicking(false)}>
        <Text style={styles.primaryText}>{t('Mở camera')}</Text>
      </Pressable>
    </ScrollView>;
  }

  const label = captureTargetLabel(course, target.weekId);
  return <CourseCapture
    key={`${target.courseId}:${target.weekId}`}
    courseId={target.courseId}
    weekId={target.weekId}
    mode={course.mode}
    label={label}
    header={<Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Đổi môn học: {label}', { label })}
      onPress={() => setPicking(true)}
      style={styles.targetButton}
    >
      <Text numberOfLines={1} style={styles.targetText}>{label}</Text>
      <Icon name="chevron.down" size={14} color="#fff" />
    </Pressable>}
    onSaved={(captureId) => router.push({ pathname: '/captures/[captureId]', params: { captureId } })}
  />;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  picker: { padding: 16, paddingBottom: 40, gap: 12, backgroundColor: colors.background },
  title: { color: colors.text, fontSize: 24, fontWeight: '900' },
  courseCard: { gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  courseSelected: { borderWidth: 2, borderColor: colors.primary },
  courseName: { color: colors.text, fontSize: 17, fontWeight: '800' },
  caption: { color: colors.muted, marginTop: 3 },
  weekRow: { gap: 8, paddingRight: 16 },
  weekChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  weekChipSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  weekText: { color: colors.text, fontWeight: '700' },
  weekTextSelected: { color: colors.onPrimary },
  primaryButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.primary },
  primaryText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' },
  targetButton: { maxWidth: 320, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: '#fff', backgroundColor: colors.overlay },
  targetText: { flexShrink: 1, color: '#fff', fontWeight: '700' }
});
