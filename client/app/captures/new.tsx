import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import type { CourseDetail } from '@/api/courses';
import { getCachedCourse } from '@/db/course.repository';
import { CourseCapture } from '@/features/capture/CourseCapture';
import { captureTargetLabel } from '@/features/capture/capture-target';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

/** Capture into a given Course/Week, opened from the course screen. */
export default function NewCaptureScreen() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ courseId?: string; weekId?: string }>();
  const courseId = first(params.courseId);
  const weekId = first(params.weekId);
  // undefined while reading the cache; null when the course or week is unknown here.
  const [course, setCourse] = useState<CourseDetail | null>();

  useEffect(() => {
    if (!courseId || !weekId) { setCourse(null); return; }
    getCachedCourse(courseId)
      .then((cached) => setCourse(cached && cached.mode !== 'TUTOR_FREE' && cached.weeks.some((week) => week.id === weekId) ? cached : null))
      .catch(() => setCourse(null));
  }, [courseId, weekId]);

  if (course === undefined) return <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>;
  if (!course || !courseId || !weekId) {
    return <View style={styles.center}>
      <Text style={styles.body}>{t('Hãy chọn môn học trước khi chụp.')}</Text>
      <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={() => router.replace('/(tabs)/courses')}>
        <Text style={styles.primaryText}>{t('Mở danh sách môn học')}</Text>
      </Pressable>
    </View>;
  }

  return <>
    <Stack.Screen options={{ headerShown: true, title: course.mode === 'PHOTO_NOTES' ? t('Chụp ghi chú') : t('Chụp slide') }} />
    <CourseCapture
      courseId={courseId}
      weekId={weekId}
      mode={course.mode}
      label={captureTargetLabel(course, weekId)}
      onSaved={(captureId) => router.replace({ pathname: '/captures/[captureId]', params: { captureId } })}
    />
  </>;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28, backgroundColor: colors.background },
  body: { color: colors.muted, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  primaryButton: { minWidth: 180, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primary, paddingHorizontal: 18 },
  primaryText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' }
});
