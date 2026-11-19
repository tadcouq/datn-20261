import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { addChapter, deleteChapter, getCourse, renameWeek, reorderChapters, type CourseDetail } from '@/api/courses';
import { ApiError } from '@/api/http';
import { DataState } from '@/components/DataState';
import { Button, Card } from '@/components/ui';
import { cacheCourseDetail } from '@/db/course.repository';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

const ERRORS: Record<string, string> = {
  WEEK_NOT_EMPTY: 'Chương còn tài liệu, ảnh chụp, thẻ hoặc buổi học nên chưa xoá được.',
  WEEK_LAST_CHAPTER: 'Môn học cần ít nhất một chương.',
  COURSE_WEEK_LIMIT_EXCEEDED: 'Môn học đã đủ số chương tối đa.'
};
const messageOf = (cause: unknown) => cause instanceof ApiError && ERRORS[cause.code] ? t(ERRORS[cause.code]!) : cause instanceof Error ? t(cause.message) : t('Vui lòng thử lại.');

/** "Quản lý chương": rename, reorder, delete empty chapters and add new ones. Every change answers with the whole course. */
export default function ChaptersScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const params = useLocalSearchParams<{ courseId: string }>();
  const courseId = Array.isArray(params.courseId) ? params.courseId[0]! : params.courseId;
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const show = useCallback((next: CourseDetail) => {
    setCourse(next);
    setTitles(Object.fromEntries(next.weeks.map((week) => [week.id, week.title])));
    void cacheCourseDetail(next).catch(() => undefined);
  }, []);
  const load = useCallback(() => {
    setFailed(false);
    getCourse(courseId).then(show).catch(() => setFailed(true));
  }, [courseId, show]);
  useEffect(() => { load(); }, [load]);

  async function run(work: () => Promise<CourseDetail>): Promise<void> {
    setBusy(true);
    try { show(await work()); }
    catch (cause) { Alert.alert(t('Chưa lưu được'), messageOf(cause)); if (course) show(course); }
    finally { setBusy(false); }
  }

  const header = <Stack.Screen options={{ headerShown: true, title: t('Quản lý chương') }} />;
  if (failed) return <>{header}<DataState loading={false} message={t('Không tải được môn học.')} onRetry={load} /></>;
  if (!course) return <>{header}<DataState loading message="" onRetry={load} /></>;
  const ids = course.weeks.map((week) => week.id);
  const move = (index: number, delta: -1 | 1) => {
    const next = [...ids];
    [next[index], next[index + delta]] = [next[index + delta]!, next[index]!];
    void run(() => reorderChapters(courseId, next));
  };
  const rename = (weekId: string, title: string) => {
    const current = course.weeks.find((week) => week.id === weekId)?.title;
    if (title.trim() && title.trim() !== current) void run(() => renameWeek(weekId, title));
  };
  const remove = (weekId: string, title: string) => Alert.alert(t('Xoá chương "{a}"?', { a: title }), t('Chỉ xoá được chương chưa có tài liệu, ảnh chụp, thẻ hay buổi học.'), [
    { text: t('Hủy'), style: 'cancel' },
    { text: t('Xoá'), style: 'destructive', onPress: () => void run(() => deleteChapter(weekId)) }
  ]);

  return <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    {header}
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{course.title}</Text>
      <Text style={styles.muted}>{t('Đổi tên rồi nhấn Xong trên bàn phím để lưu. Thứ tự ở đây là thứ tự chương trong môn.')}</Text>
      {course.weeks.map((week, index) => <Card key={week.id}>
        <Text style={styles.label}>{t('Chương {a}', { a: index + 1 })}</Text>
        <TextInput
          accessibilityLabel={t('Tên chương {a}', { a: index + 1 })}
          value={titles[week.id] ?? week.title}
          onChangeText={(title) => setTitles((current) => ({ ...current, [week.id]: title }))}
          onEndEditing={(event) => rename(week.id, event.nativeEvent.text)}
          returnKeyType="done"
          maxLength={120}
          editable={!busy}
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        <View style={styles.actions}>
          <Button label={t('Lên')} icon="arrow.up" variant="outline" disabled={busy || index === 0} onPress={() => move(index, -1)} style={styles.flexButton} />
          <Button label={t('Xuống')} icon="arrow.down" variant="outline" disabled={busy || index === ids.length - 1} onPress={() => move(index, 1)} style={styles.flexButton} />
          <Button label={t('Xoá')} icon="trash" variant="danger" disabled={busy || ids.length <= 1} onPress={() => remove(week.id, week.title)} style={styles.flexButton} />
        </View>
      </Card>)}
      <Card>
        <Text style={styles.label}>{t('Thêm chương')}</Text>
        <TextInput
          accessibilityLabel={t('Tên chương mới')}
          value={draft}
          onChangeText={setDraft}
          placeholder={t('Ví dụ: Chương 3 · Đạo hàm')}
          placeholderTextColor={colors.muted}
          maxLength={120}
          style={styles.input}
        />
        <Button label={t('Thêm')} icon="plus" loading={busy} disabled={busy || !draft.trim()} onPress={() => void run(() => addChapter(courseId, draft)).then(() => setDraft(''))} />
      </Card>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { gap: 12, padding: 16, paddingBottom: 40 },
  title: { color: colors.text, fontSize: 20, fontWeight: '900' },
  label: { color: colors.text, fontWeight: '800' },
  muted: { color: colors.muted, lineHeight: 20 },
  input: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.text, backgroundColor: colors.surface },
  actions: { flexDirection: 'row', gap: 8 },
  flexButton: { flex: 1 }
});
