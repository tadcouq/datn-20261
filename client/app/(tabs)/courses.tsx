import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { createCourse, listCourses, type CourseSummary } from '@/api/courses';
import { getSession } from '@/auth/session';
import { DataState } from '@/components/DataState';
import { listCachedCourses, replaceCourseCache, upsertCourseCache } from '@/db/course.repository';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

export default function CoursesScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const generation = useRef(0);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [totalWeeks, setTotalWeeks] = useState('12');
  const [busy, setBusy] = useState(false);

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
    return () => { generation.current++; };
  }, [load]));

  async function submit(): Promise<void> {
    setBusy(true);
    try {
      const course = await createCourse({ title: name, code, startDate, totalWeeks: Number(totalWeeks) });
      await upsertCourseCache(course);
      setName('');
      setCode('');
      router.push(('/courses/' + course.id) as never);
    } catch (cause) {
      Alert.alert(t('Không tạo được môn học'), cause instanceof Error ? t(cause.message) : t('Vui lòng thử lại.'));
    } finally {
      setBusy(false);
    }
  }

  if (loading && courses.length === 0) return <DataState loading message="" onRetry={() => void load()} />;
  if (error && courses.length === 0) return <DataState loading={false} message={t('Không tải được môn học. Kiểm tra đăng nhập và kết nối.')} onRetry={() => void load()} />;

  return <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
    <View style={styles.hero}>
      <Text style={styles.title}>{t('Môn học')}</Text>
      <Text style={styles.description}>{t('Tạo môn học, chọn tuần và thêm slide PDF hoặc PowerPoint.')}</Text>
    </View>
    <View style={styles.form}>
      <Text style={styles.sectionTitle}>{t('Tạo môn học')}</Text>
      <TextInput accessibilityLabel={t('Tên môn học')} value={name} onChangeText={setName} placeholder={t('Tên môn học')} style={styles.input} />
      <TextInput accessibilityLabel={t('Ngày bắt đầu')} value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" style={styles.input} />
      <TextInput accessibilityLabel={t('Số tuần')} value={totalWeeks} onChangeText={setTotalWeeks} keyboardType="number-pad" style={styles.input} />
      <TextInput accessibilityLabel={t('Mã môn (không bắt buộc)')} value={code} onChangeText={setCode} placeholder={t('Mã môn (không bắt buộc)')} style={styles.input} autoCapitalize="characters" />
      <Pressable accessibilityRole="button" disabled={!name.trim() || busy} onPress={() => void submit()} style={[styles.primaryButton, (!name.trim() || busy) && styles.disabled]}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{t('Tạo')}</Text>}
      </Pressable>
    </View>
    <Text style={styles.sectionTitle}>{t('Môn học của bạn')}</Text>
    {courses.length === 0 ? <Text style={styles.empty}>{t('Chưa có môn học. Tạo môn đầu tiên ở trên.')}</Text> : null}
    {courses.map((course) => <Pressable
      key={course.id}
      accessibilityRole="button"
      onPress={() => router.push(('/courses/' + course.id) as never)}
      style={styles.courseCard}
    >
      <View style={styles.courseText}>
        <Text style={styles.courseName}>{course.title}</Text>
        {course.code ? <Text style={styles.caption}>{course.code}</Text> : null}
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>)}
  </ScrollView>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { padding: 16, paddingBottom: 40, gap: 14, backgroundColor: colors.background },
  hero: { gap: 5 },
  title: { color: colors.text, fontSize: 28, fontWeight: '900' },
  description: { color: colors.muted, lineHeight: 21 },
  form: { gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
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
