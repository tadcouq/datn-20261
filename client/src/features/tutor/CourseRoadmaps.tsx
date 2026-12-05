import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { listTutorSessions, type TutorSessionListItem } from '@/api/tutor';
import { Card } from '@/components/ui';
import { planProgress } from '@/domain/tutor';
import { t } from '@/i18n/core';
import { useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

/** "Lộ trình gia sư": tutor sessions with a roadmap across every week of the course. Renders nothing when there are none. */
export function CourseRoadmaps({ courseId }: { courseId: string }) {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [rows, setRows] = useState<TutorSessionListItem[]>([]);

  useFocusEffect(useCallback(() => {
    let live = true;
    void listTutorSessions({ courseId })
      .then((sessions) => { if (live) setRows(sessions.filter((session) => session.plan?.total > 0)); })
      .catch(() => { if (live) setRows([]); });
    return () => { live = false; };
  }, [courseId]));

  if (!rows.length) return null;
  return <Card>
    <Text style={styles.title}>{t('Lộ trình gia sư')}</Text>
    {rows.map((session) => {
      const progress = planProgress(session.plan);
      return <Pressable key={session.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/tutor/plan/[sessionId]', params: { sessionId: session.id } })} style={styles.row}>
        <Text style={styles.week}>{session.weekTitle}</Text>
        <Text numberOfLines={1} style={styles.goal}>{session.goal}</Text>
        <View style={styles.track}><View style={[styles.fill, { width: `${Math.round(progress.ratio * 100)}%` }]} /></View>
        <Text style={styles.muted}>{t('{a}/{b} bước đã kiểm tra', { a: progress.done, b: progress.total })}
          {session.assessment ? ` · ${t('Mức hiểu: {a}/5', { a: session.assessment.understanding })}` : ''}</Text>
      </Pressable>;
    })}
  </Card>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  row: { gap: 4, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  week: { color: colors.text, fontWeight: '800' },
  goal: { color: colors.muted },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: colors.primary },
  muted: { color: colors.muted, lineHeight: 19 }
});
