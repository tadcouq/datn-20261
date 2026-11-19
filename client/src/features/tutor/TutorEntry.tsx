import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { CourseMode } from '@/api/courses';
import { ApiError } from '@/api/http';
import { createTutorSession, endTutor, getAiRuntimes, getTutorSession, listTutorSessions, setTutorPreference, type AiRuntimes, type TutorSessionListItem } from '@/api/tutor';
import { Button, Card, StatusBadge } from '@/components/ui';
import { isTutorActive, nodesFromDetail, pickTutorRuntime, planProgress, type TutorNode } from '@/domain/tutor';
import { PlanGraph } from '@/features/tutor/PlanGraph';
import { getLocale, t } from '@/i18n/core';
import { Alert } from '@/platform/alert';
import { useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

/**
 * "Learn with the AI tutor" card on a course week. /ai/runtimes only lists Claude Agent for the admin
 * or once the host opened it for members, so otherwise this renders nothing. Offered but not yet
 * switched on by the user shows a small prompt to turn it on. TUTOR_FREE and PHOTO_NOTES courses pass
 * their hidden week; the copy then talks about the goal or the course's photos instead of a week.
 */
/** `chapters`: the course is organised by chapters, so the copy says "chương" instead of "tuần". */
export function TutorEntry({ weekId, mode = 'FULL', courseTitle, chapters = false }: { weekId: string; mode?: CourseMode; courseTitle: string; chapters?: boolean }) {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [runtime, setRuntime] = useState<NonNullable<AiRuntimes['tutor']> | null>(null);
  const [sessions, setSessions] = useState<TutorSessionListItem[]>([]);
  const [mini, setMini] = useState<{ sessionId: string; nodes: TutorNode[]; activeKey: string | null } | null>(null);
  const [goal, setGoal] = useState('');
  const [starting, setStarting] = useState(false);
  const [enabling, setEnabling] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const copy = tutorCopy(mode, courseTitle, chapters);

  const load = useCallback(async () => {
    const runtimes = await getAiRuntimes().catch(() => ({} as AiRuntimes));
    const found = pickTutorRuntime<NonNullable<AiRuntimes['tutor']>>({ tutor: runtimes.tutor, claudeAgent: runtimes.claudeAgent as NonNullable<AiRuntimes['tutor']> | undefined });
    setRuntime(found);
    if (found?.optedIn && found.status === 'ready') {
      const list = await listTutorSessions({ weekId }).catch(() => [] as TutorSessionListItem[]);
      setSessions(list);
      // One detail fetch, only for the newest session that has a roadmap.
      const withPlan = list.filter((session) => session.plan?.total > 0).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (withPlan) {
        const detail = await getTutorSession(withPlan.id).catch(() => null);
        setMini(detail ? { sessionId: withPlan.id, nodes: nodesFromDetail(detail), activeKey: null } : null);
      } else setMini(null);
    }
    setLoaded(true);
  }, [weekId]);

  useEffect(() => { setSessions([]); setMini(null); setRuntime(null); setLoaded(false); }, [weekId]);
  // Refresh when coming back from a lesson so its status is current.
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (!runtime) {
    // The tutor is all a TUTOR_FREE course has, so say why the screen is empty.
    return mode === 'TUTOR_FREE' && loaded ? <Card>
      <Text style={styles.title}>{t('Gia sư AI')}</Text>
      <Text style={styles.muted}>{t('Server này chưa mở gia sư AI. Môn Gia sư tự do chỉ học được khi chủ server bật gia sư.')}</Text>
    </Card> : null;
  }
  // An older server only reports claudeAgent, which has no label.
  const runtimeName = (runtime as { label?: string }).label ?? 'Claude Agent';
  if (!runtime.optedIn) {
    return <Card>
      <Text style={styles.title}>{t('Gia sư AI')}</Text>
      <Text style={styles.muted}>{t('Server này có gia sư AI. Bật trong Cài đặt, hoặc bật nhanh tại đây.')}</Text>
      <Button label={t('Bật gia sư AI')} loading={enabling} onPress={() => void enable()} />
    </Card>;
  }
  if (runtime.status !== 'ready') {
    return <Card>
      <Text style={styles.title}>{t('Gia sư AI')}</Text>
      <Text style={styles.muted}>{t('{name} trên server chưa sẵn sàng.', { name: runtimeName })}{runtime.message ? ` ${runtime.message}` : ''}</Text>
    </Card>;
  }

  async function enable(): Promise<void> {
    setEnabling(true);
    try {
      await setTutorPreference(true);
      await load();
    } catch (cause) {
      Alert.alert(t('Không lưu được'), cause instanceof Error ? t(cause.message) : t('Vui lòng thử lại.'));
    } finally {
      setEnabling(false);
    }
  }

  const active = sessions.find((session) => isTutorActive(session.status));
  const past = sessions.filter((session) => session !== active).slice(0, 3);
  const openPlan = (sessionId: string) => router.push({ pathname: '/tutor/plan/[sessionId]', params: { sessionId } });
  const miniSession = mini ? sessions.find((session) => session.id === mini.sessionId) : undefined;
  const open = (sessionId: string) => router.push({ pathname: '/tutor/[sessionId]', params: { sessionId } });

  async function start(): Promise<void> {
    setStarting(true);
    try {
      if (active) await endTutor(active.id);
      const session = await createTutorSession(weekId, goal.trim() || copy.defaultGoal);
      setGoal('');
      open(session.id);
    } catch (cause) {
      Alert.alert(t('Không bắt đầu được buổi học'), startError(cause, mode, chapters));
    } finally {
      setStarting(false);
    }
  }

  function confirmStart(): void {
    if (!active) { void start(); return; }
    Alert.alert(t('Bắt đầu buổi mới?'), t('Buổi học đang dở sẽ kết thúc.'), [
      { text: t('Hủy'), style: 'cancel' },
      { text: t('Bắt đầu'), style: 'destructive', onPress: () => void start() }
    ]);
  }

  return <Card>
    <View style={styles.header}>
      <Text style={styles.title}>{t('Gia sư AI')}</Text>
      <StatusBadge label={t('{name} · do server cung cấp', { name: runtimeName })} tone="success" />
    </View>
    <Text style={styles.muted}>{copy.description}</Text>
    {active ? <Button label={t('Tiếp tục buổi học')} icon="play.fill" onPress={() => open(active.id)} /> : null}
    <TextInput
      value={goal}
      onChangeText={setGoal}
      placeholder={copy.placeholder}
      placeholderTextColor={styles.placeholder.color}
      maxLength={500}
      style={styles.input}
    />
    <Button label={active ? t('Bắt đầu buổi mới') : t('Học với gia sư')} variant={active ? 'outline' : 'primary'} loading={starting} onPress={confirmStart} />
    {mini && miniSession && mini.nodes.length ? <Pressable accessibilityRole="button" accessibilityLabel={t('Mở lộ trình')} onPress={() => openPlan(mini.sessionId)} style={styles.mini}>
      <Text style={styles.subtitle}>{t('Lộ trình')}</Text>
      <PlanGraph nodes={mini.nodes} activeKey={mini.activeKey} compact />
      <Text style={styles.muted}>{t('{a}/{b} bước đã kiểm tra', { a: planProgress(miniSession.plan).done, b: planProgress(miniSession.plan).total })}</Text>
    </Pressable> : null}
    {past.length ? <View style={styles.history}>
      <Text style={styles.subtitle}>{t('Buổi trước')}</Text>
      {past.map((session) => <Pressable key={session.id} accessibilityRole="button" onPress={() => open(session.id)} style={styles.row}>
        <Text numberOfLines={1} style={styles.rowTitle}>{session.goal}</Text>
        <Text style={styles.muted}>{new Date(session.createdAt).toLocaleDateString(getLocale())} · {session.status === 'FAILED' ? t('Lỗi') : t('Đã kết thúc')}{session.plan?.total > 0 ? ` · ${planProgress(session.plan).done}/${session.plan.total}` : ''}</Text>
      </Pressable>)}
    </View> : null}
  </Card>;
}

function tutorCopy(mode: CourseMode, courseTitle: string, chapters: boolean) {
  if (mode === 'TUTOR_FREE') return {
    description: t('Gia sư dạy theo mục tiêu bạn đặt ra, không dựa trên tài liệu: hỏi bạn biết gì trước, lập kế hoạch rồi giảng và kiểm tra lại.'),
    placeholder: t('Bạn muốn học gì trong môn này? (không bắt buộc)'),
    defaultGoal: t('Nắm những ý cơ bản của môn {course}', { course: courseTitle })
  };
  if (mode === 'PHOTO_NOTES') return {
    description: t('Gia sư hỏi bạn biết gì trước, lập kế hoạch rồi giảng theo ảnh chụp ghi chú của môn và kiểm tra lại.'),
    placeholder: t('Bạn muốn hiểu gì trong các ảnh ghi chú? (không bắt buộc)'),
    defaultGoal: t('Nắm nội dung chính trong ảnh ghi chú của môn')
  };
  if (chapters) return {
    description: t('Gia sư hỏi bạn biết gì trước, lập kế hoạch rồi giảng theo slide của chương này và kiểm tra lại.'),
    placeholder: t('Bạn muốn hiểu gì trong chương này? (không bắt buộc)'),
    defaultGoal: t('Nắm nội dung chính của chương này')
  };
  return {
    description: t('Gia sư hỏi bạn biết gì trước, lập kế hoạch rồi giảng theo slide của tuần này và kiểm tra lại.'),
    placeholder: t('Bạn muốn hiểu gì trong tuần này? (không bắt buộc)'),
    defaultGoal: t('Nắm nội dung chính của tuần này')
  };
}

function startError(cause: unknown, mode: CourseMode, chapters: boolean): string {
  if (cause instanceof ApiError && cause.code === 'TUTOR_WEEK_EMPTY') {
    return mode === 'PHOTO_NOTES'
      ? t('Môn này chưa có ảnh chụp nào có chữ để gia sư dựa vào.')
      : chapters
      ? t('Chương này chưa có slide hay ảnh chụp đã gắn slide để gia sư dựa vào.')
      : t('Tuần này chưa có slide hay ảnh chụp đã gắn slide để gia sư dựa vào.');
  }
  if (cause instanceof ApiError && cause.code === 'TUTOR_NOT_OFFERED') return t('Server này đã tắt gia sư AI cho thành viên.');
  if (cause instanceof ApiError && cause.code === 'TUTOR_NOT_ENABLED') return t('Hãy bật gia sư AI trong Cài đặt trước.');
  if (cause instanceof ApiError && cause.code === 'TUTOR_SESSION_ACTIVE') return t('Đang có một buổi học khác chưa kết thúc. Hãy mở buổi đó và kết thúc trước.');
  return cause instanceof Error ? t(cause.message) : t('Vui lòng thử lại.');
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  subtitle: { color: colors.text, fontWeight: '800' },
  muted: { color: colors.muted, lineHeight: 19 },
  placeholder: { color: colors.muted },
  input: { minHeight: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.text, backgroundColor: colors.background },
  mini: { gap: 6 },
  history: { gap: 8 },
  row: { gap: 2, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowTitle: { color: colors.text, fontWeight: '700' }
});
