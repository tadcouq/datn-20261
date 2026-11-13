import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { getTutorSession, type TutorSessionDetail } from '@/api/tutor';
import { DataState } from '@/components/DataState';
import { nodesFromDetail, planProgress, reduceTutor, type TutorNode } from '@/domain/tutor';
import { PlanGraph } from '@/features/tutor/PlanGraph';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

/** Full-screen roadmap of one tutor session: tap a node for its summary, status and the questions asked there. */
export default function TutorPlanScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const params = useLocalSearchParams<{ sessionId: string }>();
  const sessionId = Array.isArray(params.sessionId) ? params.sessionId[0]! : params.sessionId;
  const [detail, setDetail] = useState<TutorSessionDetail | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    getTutorSession(sessionId).then(setDetail).catch(() => setFailed(true));
  }, [sessionId]);
  useEffect(() => { load(); }, [load]);

  const nodes = useMemo(() => (detail ? nodesFromDetail(detail) : []), [detail]);
  const state = useMemo(() => (detail ? reduceTutor(detail.events) : null), [detail]);
  const header = <Stack.Screen options={{ headerShown: true, title: t('Lộ trình') }} />;

  if (failed) return <>{header}<DataState loading={false} message={t('Không tải được lộ trình.')} onRetry={load} /></>;
  if (!detail) return <>{header}<DataState loading message="" onRetry={load} /></>;
  if (!nodes.length) return <>{header}<DataState loading={false} message={t('Phiên chưa có lộ trình')} onRetry={load} /></>;

  const checked = planProgress({ total: nodes.length, known: 0, checked: nodes.filter((node) => node.status === 'CHECKED').length });
  const questionsOf = (node: TutorNode) => (state?.items ?? []).filter((item) => item.type === 'question' && item.nodeKey === node.key);

  return <>
    {header}
    <View style={styles.screen}>
      <Text style={styles.goal} numberOfLines={2}>{detail.session.goal}</Text>
      <Text style={styles.muted}>{t('{a}/{b} bước đã kiểm tra', { a: checked.done, b: checked.total })}</Text>
      <PlanGraph nodes={nodes} activeKey={state?.activeNodeKey ?? null} fill renderDetail={(node) => {
        const questions = questionsOf(node);
        return questions.length ? <View style={styles.questions}>
          <Text style={styles.label}>{t('Câu hỏi ở bước này')}</Text>
          {questions.map((item) => item.type === 'question' ? <Text key={item.seq} style={styles.question}>• {item.question}</Text> : null)}
        </View> : null;
      }} />
    </View>
  </>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, gap: 8, padding: 16, backgroundColor: colors.background },
  goal: { color: colors.text, fontSize: 16, fontWeight: '800' },
  muted: { color: colors.muted },
  label: { color: colors.text, fontWeight: '800' },
  questions: { gap: 4 },
  question: { color: colors.text, lineHeight: 21 }
});
