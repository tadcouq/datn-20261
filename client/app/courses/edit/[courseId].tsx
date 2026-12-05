import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { archiveCourse, getCourse, updateCourseInfo, type CourseDetail } from '@/api/courses';
import { DataState } from '@/components/DataState';
import { Button, Card } from '@/components/ui';
import { cacheCourseDetail, removeCachedCourse } from '@/db/course.repository';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { syncCardReviews } from '@/queue/card-review-sync';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

const messageOf = (cause: unknown) => cause instanceof Error ? t(cause.message) : t('Vui lòng thử lại.');

/** "Sửa môn học": rename the course, change or clear its code, or delete (archive) it. */
export default function EditCourseScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ courseId: string }>();
  const courseId = Array.isArray(params.courseId) ? params.courseId[0]! : params.courseId;
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [examDate, setExamDate] = useState('');

  const load = useCallback(() => {
    setFailed(false);
    getCourse(courseId).then((loaded) => {
      setCourse(loaded);
      setTitle(loaded.title);
      setCode(loaded.code ?? '');
      setExamDate(loaded.examDate ?? '');
    }).catch(() => setFailed(true));
  }, [courseId]);
  useEffect(() => { load(); }, [load]);

  async function save(): Promise<void> {
    setBusy(true);
    try {
      const updated = await updateCourseInfo(courseId, { title: title.trim(), code: code.trim(), examDate: examDate.trim() || null });
      await cacheCourseDetail(updated);
      // Cached cards carry the exam date for the review screen.
      void syncCardReviews().catch(() => undefined);
      router.back();
    } catch (cause) {
      Alert.alert(t('Chưa lưu được'), messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  const remove = () => Alert.alert(t('Xoá môn "{a}"?', { a: course?.title ?? '' }), t('Môn học, tài liệu, ảnh chụp, thẻ và buổi gia sư của môn sẽ không còn hiện trong app.'), [
    { text: t('Hủy'), style: 'cancel' },
    { text: t('Xoá'), style: 'destructive', onPress: () => void (async () => {
      setBusy(true);
      try {
        await archiveCourse(courseId);
        await removeCachedCourse(courseId);
        router.replace('/(tabs)/courses');
      } catch (cause) {
        Alert.alert(t('Chưa xoá được'), messageOf(cause));
        setBusy(false);
      }
    })() }
  ]);

  const header = <Stack.Screen options={{ headerShown: true, title: t('Sửa môn học') }} />;
  if (failed) return <>{header}<DataState loading={false} message={t('Không tải được môn học.')} onRetry={load} /></>;
  if (!course) return <>{header}<DataState loading message="" onRetry={load} /></>;
  const examValid = !examDate.trim() || /^\d{4}-\d{2}-\d{2}$/.test(examDate.trim());
  const unchanged = title.trim() === course.title && code.trim() === (course.code ?? '') && examDate.trim() === (course.examDate ?? '');

  return <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    {header}
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Card>
        <Text style={styles.label}>{t('Tên môn học')}</Text>
        <TextInput
          accessibilityLabel={t('Tên môn học')}
          value={title}
          onChangeText={setTitle}
          maxLength={120}
          editable={!busy}
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        <Text style={styles.label}>{t('Mã môn (không bắt buộc)')}</Text>
        <TextInput
          accessibilityLabel={t('Mã môn (không bắt buộc)')}
          value={code}
          onChangeText={setCode}
          maxLength={30}
          autoCapitalize="characters"
          editable={!busy}
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        <Text style={styles.label}>{t('Ngày thi (không bắt buộc)')}</Text>
        <TextInput
          accessibilityLabel={t('Ngày thi (không bắt buộc)')}
          value={examDate}
          onChangeText={setExamDate}
          placeholder={t('Ví dụ 2026-12-20')}
          maxLength={10}
          editable={!busy}
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        {!examValid ? <Text style={styles.error}>{t('Nhập ngày theo dạng YYYY-MM-DD, hoặc để trống.')}</Text> : null}
        <Button label={t('Lưu thay đổi')} icon="checkmark" loading={busy} disabled={busy || !title.trim() || unchanged || !examValid} onPress={() => void save()} />
      </Card>
      <Button label={t('Xoá môn học')} icon="trash" variant="danger" disabled={busy} onPress={remove} />
    </ScrollView>
  </KeyboardAvoidingView>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { gap: 12, padding: 16, paddingBottom: 40 },
  label: { color: colors.text, fontWeight: '800' },
  error: { color: colors.danger },
  input: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.text, backgroundColor: colors.surface }
});
