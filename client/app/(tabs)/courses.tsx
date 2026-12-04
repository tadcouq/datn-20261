import { useCallback, useRef, useState } from 'react';
import { Icon } from '@/components/ui';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { listCourses, type CourseSummary } from '@/api/courses';
import { listSharedCourses, type SharedCourseSummary } from '@/api/shared';
import { getSession } from '@/auth/session';
import { DataState } from '@/components/DataState';
import { listCachedCourses, replaceCourseCache } from '@/db/course.repository';
import { courseModeLabel } from '@/domain/course-mode';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

export default function CoursesScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const router = useRouter();
  const generation = useRef(0);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [shared, setShared] = useState<SharedCourseSummary[]>([]);

  const load = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true);
    setError(false);
    const cached = await listCachedCourses().catch(() => []);
    if (current === generation.current && cached.length) setCourses(cached);
    try {
      if (!await getSession()) throw new Error('Cần đăng nhập');
      const remote = await listCourses();
      await replaceCourseCache(remote);
      if (current === generation.current) setCourses(remote);
    } catch {
      if (current === generation.current && cached.length === 0) setError(true);
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    // Online only; a failure just hides the section.
    listSharedCourses().then(setShared).catch(() => setShared([]));
    return () => { generation.current++; };
  }, [load]));

  if (loading && courses.length === 0) return <DataState loading message="" onRetry={() => void load()} />;
  if (error && courses.length === 0) return <DataState loading={false} message={t('Không tải được môn học. Kiểm tra đăng nhập và kết nối.')} onRetry={() => void load()} />;

  return <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
    <Text style={styles.title}>{t('Môn học')}</Text>
    <Pressable accessibilityRole="button" onPress={() => router.push('/courses/new' as never)} style={styles.primaryButton}>
      <Text style={styles.primaryText}>{t('Tạo môn học')}</Text>
    </Pressable>
    <Text style={styles.sectionTitle}>{t('Môn học của bạn')}</Text>
    {courses.length === 0 ? <Text style={styles.empty}>{t('Chưa có môn học. Nhấn Tạo môn học để bắt đầu.')}</Text> : null}
    {courses.map((course) => <Pressable
      key={course.id}
      accessibilityRole="button"
      onPress={() => router.push(('/courses/' + course.id) as never)}
      style={styles.courseCard}
    >
      <View style={styles.courseText}>
        <Text style={styles.courseName}>{course.title}</Text>
        <Text style={styles.caption}>{[course.code, courseModeLabel(course.mode)].filter(Boolean).join(' · ')}</Text>
      </View>
      <Icon name="chevron.right" size={18} color={colors.primary} />
    </Pressable>)}
    {shared.length ? <>
      <Text style={styles.sectionTitle}>{t('Từ thành viên trong server')}</Text>
      {shared.map((course) => <Pressable
        key={course.id}
        accessibilityRole="button"
        onPress={() => router.push(('/shared/' + course.id) as never)}
        style={styles.courseCard}
      >
        <View style={styles.courseText}>
          <Text style={styles.courseName}>{course.title}</Text>
          <Text style={styles.caption}>{[course.code, courseModeLabel(course.mode), course.ownerName].filter(Boolean).join(' · ')}</Text>
        </View>
        <Icon name="chevron.right" size={18} color={colors.primary} />
      </Pressable>)}
    </> : null}
  </ScrollView>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { padding: 16, paddingBottom: 40, gap: 14, backgroundColor: colors.background },
  hero: { gap: 5 },
  title: { color: colors.text, fontSize: 28, fontWeight: '900' },
  description: { color: colors.muted, lineHeight: 21 },
  form: { gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  label: { color: colors.text, fontWeight: '700' },
  modes: { gap: 8 },
  modeOption: { gap: 2, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  modeSelected: { borderWidth: 2, borderColor: colors.primary },
  modeLabel: { color: colors.text, fontWeight: '800' },
  input: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.text, backgroundColor: colors.background },
  primaryButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primary },
  primaryText: { color: colors.onPrimary, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  empty: { padding: 22, textAlign: 'center', color: colors.muted },
  courseCard: { minHeight: 72, flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  courseText: { flex: 1, gap: 4 },
  courseName: { color: colors.text, fontSize: 18, fontWeight: '800' },
  caption: { color: colors.muted },
  chevron: { color: colors.primary, fontSize: 30, fontWeight: '500' }
});
