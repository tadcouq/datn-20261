import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ApiError } from '@/api/http';
import { createTutorSession, endTutor, getAiRuntimes, listTutorSessions, setTutorPreference, type AiRuntimes, type TutorSessionView } from '@/api/tutor';
import { Button, Card, StatusBadge } from '@/components/ui';
import { isTutorActive } from '@/domain/tutor';
import { getLocale, t } from '@/i18n/core';
import { Alert } from '@/platform/alert';
import { useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

/**
 * "Learn with the AI tutor" card on a course week. /ai/runtimes only lists Claude Agent for the admin
 * or once the host opened it for members, so otherwise this renders nothing. Offered but not yet
 * switched on by the user shows a small prompt to turn it on.
 */
export function TutorEntry({ weekId }: { weekId: string }) {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [runtime, setRuntime] = useState<AiRuntimes['claudeAgent'] | null>(null);
  const [sessions, setSessions] = useState<TutorSessionView[]>([]);
  const [goal, setGoal] = useState('');
  const [starting, setStarting] = useState(false);
  const [enabling, setEnabling] = useState(false);

  const load = useCallback(async () => {
    const runtimes = await getAiRuntimes().catch(() => ({} as AiRuntimes));
    setRuntime(runtimes.claudeAgent ?? null);
    if (runtimes.claudeAgent?.optedIn && runtimes.claudeAgent.status === 'ready') setSessions(await listTutorSessions(weekId).catch(() => []));
  }, [weekId]);

  useEffect(() => { setSessions([]); setRuntime(null); }, [weekId]);
  // Refresh when coming back from a lesson so its status is current.
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (!runtime) return null;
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
      <Text style={styles.muted}>{t('Claude Agent trên server chưa sẵn sàng.')}{runtime.message ? ` ${runtime.message}` : ''}</Text>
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
  const open = (sessionId: string) => router.push({ pathname: '/tutor/[sessionId]', params: { sessionId } });

  async function start(): Promise<void> {
    setStarting(true);
    try {
      if (active) await endTutor(active.id);
      const session = await createTutorSession(weekId, goal.trim() || t('Nắm nội dung chính của tuần này'));
      setGoal('');
      open(session.id);
    } catch (cause) {
      Alert.alert(t('Không bắt đầu được buổi học'), startError(cause));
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
      <StatusBadge label={t('Claude · do server cung cấp')} tone="success" />
    </View>
    <Text style={styles.muted}>{t('Gia sư hỏi bạn biết gì trước, lập kế hoạch rồi giảng theo slide của tuần này và kiểm tra lại.')}</Text>
    {active ? <Button label={t('Tiếp tục buổi học')} icon="play.fill" onPress={() => open(active.id)} /> : null}
    <TextInput
      value={goal}
      onChangeText={setGoal}
      placeholder={t('Bạn muốn hiểu gì trong tuần này? (không bắt buộc)')}
      placeholderTextColor={styles.placeholder.color}
      maxLength={500}
      style={styles.input}
    />
    <Button label={active ? t('Bắt đầu buổi mới') : t('Học với gia sư')} variant={active ? 'outline' : 'primary'} loading={starting} onPress={confirmStart} />
    {past.length ? <View style={styles.history}>
      <Text style={styles.subtitle}>{t('Buổi trước')}</Text>
      {past.map((session) => <Pressable key={session.id} accessibilityRole="button" onPress={() => open(session.id)} style={styles.row}>
        <Text numberOfLines={1} style={styles.rowTitle}>{session.goal}</Text>
        <Text style={styles.muted}>{new Date(session.createdAt).toLocaleDateString(getLocale())} · {session.status === 'FAILED' ? t('Lỗi') : t('Đã kết thúc')}</Text>
      </Pressable>)}
    </View> : null}
  </Card>;
}

function startError(cause: unknown): string {
  if (cause instanceof ApiError && cause.code === 'TUTOR_WEEK_EMPTY') return t('Tuần này chưa có slide hay ảnh chụp đã gắn slide để gia sư dựa vào.');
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
  history: { gap: 8 },
  row: { gap: 2, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowTitle: { color: colors.text, fontWeight: '700' }
});
