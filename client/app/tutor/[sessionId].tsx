import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { answerTutor, endTutor, getTutorSession, resumeTutor, type TutorSessionView } from '@/api/tutor';
import { followTutorSession } from '@/api/tutor-stream';
import { listSlides, type SlideSummary } from '@/api/slides';
import { DataState } from '@/components/DataState';
import { Button, Card } from '@/components/ui';
import { PlanGraph, PlanOutline } from '@/features/tutor/PlanGraph';
import { isTutorActive, mergeEvents, parseMarkdown, reduceTutor, sourceLabel, type PendingQuestion, type Span, type TimelineItem, type TutorAssessment, type TutorEvent, type TutorRefs } from '@/domain/tutor';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

const CONFIDENCE = ['Đoán', 'Hơi chắc', 'Khá chắc', 'Chắc chắn'] as const;

export default function TutorSessionScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ sessionId: string }>();
  const sessionId = Array.isArray(params.sessionId) ? params.sessionId[0]! : params.sessionId;
  const [session, setSession] = useState<TutorSessionView>();
  const [events, setEvents] = useState<TutorEvent[]>([]);
  const [typing, setTyping] = useState('');
  const [connected, setConnected] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [slide, setSlide] = useState<SlideSummary | null>(null);
  const slidesCache = useRef<SlideSummary[] | null>(null);
  const scroll = useRef<ScrollView>(null);
  const [planOpen, setPlanOpen] = useState(true);

  const refreshSession = useCallback(async () => {
    const detail = await getTutorSession(sessionId);
    setSession(detail.session);
    setEvents((current) => mergeEvents(current, detail.events));
    return detail;
  }, [sessionId]);

  useEffect(() => {
    let stop: (() => void) | null = null;
    let cancelled = false;
    refreshSession().then((detail) => {
      if (cancelled) return;
      const lastSeq = detail.events.reduce((max, event) => Math.max(max, event.seq), 0);
      if (!isTutorActive(detail.session.status)) return; // closed lessons are read-only
      stop = followTutorSession(sessionId, lastSeq, {
        onEvent: (event) => {
          setTyping('');
          setEvents((current) => mergeEvents(current, [event]));
          if (event.kind === 'ended') stop?.();
          // Status lives on the session row; re-read it when the lesson changes state.
          if (['ended', 'error', 'learner_answer', 'tool_call'].includes(event.kind)) void refreshSession().catch(() => undefined);
        },
        onDelta: (text) => setTyping((current) => current + text),
        onConnection: setConnected
      });
    }, () => { if (!cancelled) setLoadError(true); });
    return () => { cancelled = true; stop?.(); };
  }, [refreshSession, sessionId]);

  const state = useMemo(() => reduceTutor(events), [events]);
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50); }, [state.items.length, typing.length > 0]);

  async function openSource(source: string): Promise<void> {
    const ref = state.refs[source];
    if (!ref?.slideId || !session) return;
    try {
      slidesCache.current ??= await listSlides(session.weekId);
      setSlide(slidesCache.current.find((candidate) => candidate.id === ref.slideId) ?? null);
    } catch (cause) {
      Alert.alert(t('Không tải được slide'), cause instanceof Error ? t(cause.message) : t('Vui lòng thử lại.'));
    }
  }

  async function act(work: () => Promise<unknown>, failure: string): Promise<void> {
    setBusy(true);
    try { await work(); await refreshSession(); }
    catch (cause) { Alert.alert(t(failure), cause instanceof Error ? t(cause.message) : t('Vui lòng thử lại.')); }
    finally { setBusy(false); }
  }

  function confirmEnd(): void {
    Alert.alert(t('Kết thúc buổi học?'), t('Gia sư sẽ tổng kết và đánh giá phần đã học trước khi dừng. Bạn có thể bắt đầu buổi mới bất cứ lúc nào.'), [
      { text: t('Hủy'), style: 'cancel' },
      { text: t('Kết thúc'), style: 'destructive', onPress: () => void act(() => endTutor(sessionId), 'Không kết thúc được buổi học') }
    ]);
  }

  if (loadError) return <DataState loading={false} message={t('Không tải được buổi học.')} onRetry={() => { setLoadError(false); void refreshSession().catch(() => setLoadError(true)); }} />;
  if (!session) return <DataState loading message="" onRetry={() => undefined} />;

  const active = isTutorActive(session.status);
  const thinking = active && !state.pending && session.status === 'RUNNING';
  const paused = active && !state.pending && session.status === 'IDLE';

  return <>
    <Stack.Screen options={{
      headerShown: true,
      title: t('Gia sư AI'),
      headerRight: () => active && !state.ending ? <Pressable accessibilityRole="button" onPress={confirmEnd} hitSlop={10}><Text style={styles.headerAction}>{t('Kết thúc')}</Text></Pressable> : null
    }} />
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      {/* Pinned above the timeline: the timeline scrolls to its end on every new message. */}
      {state.nodes.length ? <View style={styles.plan}>
        <View style={styles.planHeader}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: planOpen }} onPress={() => setPlanOpen((open) => !open)} style={styles.planToggle}>
            <Text style={styles.planTitle}>{t('Lộ trình')}</Text>
            <Text style={styles.link}>{planOpen ? '▾' : '▸'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Mở rộng lộ trình')} hitSlop={10} onPress={() => router.push({ pathname: '/tutor/plan/[sessionId]', params: { sessionId } })}>
            <Text style={styles.link}>{t('Mở rộng')} ⤢</Text>
          </Pressable>
        </View>
        {planOpen ? <>
          <PlanOutline nodes={state.nodes} activeKey={state.activeNodeKey} brief />
          <PlanGraph nodes={state.nodes} activeKey={state.activeNodeKey} />
        </> : null}
      </View> : null}
      <ScrollView ref={scroll} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {state.items.map((item) => <TimelineEntry key={item.seq} item={item} refs={state.refs} onSource={(source) => void openSource(source)} styles={styles} />)}
        {state.ended ? <Card>
          <Text style={styles.cardTitle}>{state.ended.by === 'tutor' ? t('Tổng kết buổi học') : t('Bạn đã kết thúc buổi học')}</Text>
          {state.ended.recap ? <Markdown source={state.ended.recap} styles={styles} /> : null}
          {state.ended.nextSteps.length ? <>
            <Text style={styles.label}>{t('Bước tiếp theo')}</Text>
            {state.ended.nextSteps.map((step, i) => <Text key={i} style={styles.body}>• {step}</Text>)}
          </> : null}
          {state.ended.assessment ? <AssessmentView assessment={state.ended.assessment} styles={styles} /> : null}
          {state.ended.cards ? <>
            <Text style={styles.body}>{t('Gia sư đã viết {0} thẻ nháp cho các điểm cần ôn. Duyệt chúng trong tab Thẻ ôn.', { 0: state.ended.cards })}</Text>
            <Button label={t('Mở thẻ nháp')} icon="rectangle.stack" variant="outline" onPress={() => router.push('/(tabs)/cards')} />
          </> : null}
        </Card> : null}
        {session.status === 'FAILED' ? <Card>
          <Text style={styles.cardTitle}>{t('Buổi học bị dừng do lỗi')}</Text>
          {session.lastError ? <Text style={styles.body}>{session.lastError}</Text> : null}
        </Card> : null}
        {thinking ? <View style={styles.typing}>
          <ActivityIndicator />
          <Text style={styles.typingText} numberOfLines={4}>{state.ending ? t('Gia sư đang tổng kết buổi học…') : typing || t('Gia sư đang soạn…')}</Text>
        </View> : null}
        {paused ? <Card>
          <Text style={styles.body}>{t('Buổi học đang tạm dừng.')}</Text>
          <Button label={t('Tiếp tục')} loading={busy} onPress={() => void act(() => resumeTutor(sessionId), 'Không tiếp tục được buổi học')} />
        </Card> : null}
        {!connected && active ? <Text style={styles.muted}>{t('Mất kết nối, đang thử kết nối lại…')}</Text> : null}
      </ScrollView>
      {state.pending && active ? <AnswerComposer
        key={state.pending.toolCallId}
        question={state.pending}
        busy={busy}
        onSubmit={(answer) => act(() => answerTutor(sessionId, { toolCallId: state.pending!.toolCallId, ...answer }), 'Không gửi được câu trả lời')}
        styles={styles}
      /> : null}
    </KeyboardAvoidingView>
    <Modal visible={slide !== null} transparent animationType="fade" onRequestClose={() => setSlide(null)}>
      <Pressable style={styles.modal} onPress={() => setSlide(null)} accessibilityRole="button" accessibilityLabel={t('Đóng')}>
        {slide ? <View style={styles.modalCard}>
          <Image source={{ uri: slide.thumbnailUrl }} style={styles.slideImage} resizeMode="contain" />
          <Text style={styles.body}>{slide.deckFileName} · {t('Slide {n}', { n: slide.index })}</Text>
        </View> : null}
      </Pressable>
    </Modal>
  </>;
}

type Styles = ReturnType<typeof createStyles>;

function TimelineEntry({ item, refs, onSource, styles }: { item: TimelineItem; refs: TutorRefs; onSource(source: string): void; styles: Styles }) {
  switch (item.type) {
    case 'goal':
      return <View style={styles.goal}><Text style={styles.label}>{t('Mục tiêu')}</Text><Text style={styles.body}>{item.goal}</Text></View>;
    case 'tutor_text':
      return <View style={styles.tutorBubble}><Text style={styles.body}>{item.text}</Text></View>;
    case 'question':
      return <View style={[styles.tutorBubble, styles.question]}>
        <Text style={styles.label}>{item.kind === 'pref' ? t('Điều kiện học') : item.kind === 'probe' ? t('Câu hỏi thăm dò') : item.kind === 'predict' ? t('Đoán trước') : t('Kiểm tra')}{item.nodeTitle ? ` · ${item.nodeTitle}` : ''}</Text>
        <Text style={styles.body}>{item.question}</Text>
        {item.options && item.answered ? item.options.map((option, i) => <Text key={i} style={styles.muted}>• {option}</Text>) : null}
      </View>;
    case 'answer':
      return <View style={styles.learnerBubble}>
        <Text style={styles.learnerText}>{item.answer}</Text>
        {item.confidence ? <Text style={styles.learnerMeta}>{t(CONFIDENCE[item.confidence - 1] ?? 'Đoán')}</Text> : null}
      </View>;
    case 'summary':
      return <Card>
        <Text style={styles.cardTitle}>{t('Gia sư đã nắm được')}</Text>
        <Text style={styles.body}>{item.summary}</Text>
        {item.known.length ? <Text style={styles.muted}>{t('Đã biết')}: {item.known.join(', ')}</Text> : null}
        {item.gaps.length ? <Text style={styles.muted}>{t('Cần học')}: {item.gaps.join(', ')}</Text> : null}
      </Card>;
    case 'plan':
      return <Card>
        <Text style={styles.cardTitle}>{t('Kế hoạch học')}</Text>
        {item.titles.map((title, i) => <Text key={i} style={styles.body}>{i + 1}. {title}</Text>)}
      </Card>;
    case 'explain':
      return <Card>
        {item.nodeTitle ? <Text style={styles.cardTitle}>{item.nodeTitle}</Text> : null}
        <Markdown source={item.markdown} styles={styles} />
        {item.sources.length ? <View style={styles.sources}>
          {item.sources.map((source) => {
            const label = sourceLabel(source, refs);
            return <Pressable key={source} accessibilityRole="button" onPress={() => onSource(source)} style={styles.sourceChip}>
              <Text style={styles.sourceText}>{label.kind === 'slide' ? t('Slide {n}', { n: label.number }) : t('Ảnh {n}', { n: label.number })}</Text>
            </Pressable>;
          })}
        </View> : null}
      </Card>;
    case 'error':
      return <Text style={styles.error}>{item.message}</Text>;
  }
}

/** The tutor's rating of this session: understanding, what went well, what to review next time. */
function AssessmentView({ assessment, styles }: { assessment: TutorAssessment; styles: Styles }) {
  const list = (title: string, items: string[]) => items.length ? <>
    <Text style={styles.label}>{t(title)}</Text>
    {items.map((item, i) => <Text key={i} style={styles.body}>• {item}</Text>)}
  </> : null;
  return <>
    <Text style={styles.label}>{t('Gia sư đánh giá')}</Text>
    <Text accessibilityLabel={t('Mức hiểu {a} trên 5', { a: assessment.understanding })} style={styles.body}>{t('Mức hiểu: {a}/5', { a: assessment.understanding })}</Text>
    {list('Điểm mạnh', assessment.strengths)}
    {list('Cần ôn thêm', assessment.weaknesses)}
    {assessment.reviewed ? list('Bài cũ đã nhớ lại', assessment.reviewed.recalled) : null}
    {assessment.reviewed ? list('Bài cũ còn quên', assessment.reviewed.forgotten) : null}
  </>;
}

function Markdown({ source, styles }: { source: string; styles: Styles }) {
  const spans = (list: Span[]) => list.map((span, i) => <Text key={i} style={[span.bold && styles.bold, span.italic && styles.italic, span.code && styles.code]}>{span.text}</Text>);
  return <View style={styles.markdown}>
    {parseMarkdown(source).map((block, i) => block.type === 'heading'
      ? <Text key={i} style={styles.cardTitle}>{spans(block.spans)}</Text>
      : block.type === 'bullet'
        ? <View key={i} style={styles.bulletRow}><Text style={styles.body}>{block.marker}</Text><Text style={[styles.body, styles.flex]}>{spans(block.spans)}</Text></View>
        : <Text key={i} style={styles.body}>{spans(block.spans)}</Text>)}
  </View>;
}

function AnswerComposer({ question, busy, onSubmit, styles }: {
  question: PendingQuestion;
  busy: boolean;
  onSubmit(answer: { answer: string; confidence?: number; thinking?: string }): Promise<void>;
  styles: Styles;
}) {
  const [answer, setAnswer] = useState('');
  const [confidence, setConfidence] = useState<number | null>(null);
  const [thinking, setThinking] = useState('');
  const [showThinking, setShowThinking] = useState(false);
  const ready = answer.trim().length > 0;
  return <View style={styles.composer}>
    {question.options ? <ScrollView style={styles.optionsScroll} contentContainerStyle={styles.options}>
      {question.options.map((option) => <Pressable key={option} accessibilityRole="radio" accessibilityState={{ selected: answer === option }} onPress={() => setAnswer(option)} style={[styles.option, answer === option && styles.optionSelected]}>
        <Text style={[styles.body, answer === option && styles.optionTextSelected]}>{option}</Text>
      </Pressable>)}
    </ScrollView> : <TextInput accessibilityLabel={t('Câu trả lời của bạn')} value={answer} onChangeText={setAnswer} multiline maxLength={4000} placeholder={t('Câu trả lời của bạn')} placeholderTextColor={styles.placeholder.color} style={styles.input} />}
    {question.kind === 'pref' ? null : <View style={styles.confidenceRow}>
      {CONFIDENCE.map((label, i) => <Pressable key={label} accessibilityRole="radio" accessibilityState={{ selected: confidence === i + 1 }} onPress={() => setConfidence(confidence === i + 1 ? null : i + 1)} style={[styles.confidence, confidence === i + 1 && styles.optionSelected]}>
        <Text style={[styles.confidenceText, confidence === i + 1 && styles.optionTextSelected]}>{t(label)}</Text>
      </Pressable>)}
    </View>}
    {showThinking
      ? <TextInput accessibilityLabel={t('Bạn đã nghĩ thế nào? (không bắt buộc)')} value={thinking} onChangeText={setThinking} multiline maxLength={4000} placeholder={t('Bạn đã nghĩ thế nào? (không bắt buộc)')} placeholderTextColor={styles.placeholder.color} style={styles.input} />
      : <Pressable accessibilityRole="button" onPress={() => setShowThinking(true)}><Text style={styles.link}>{t('Thêm suy nghĩ của bạn')}</Text></Pressable>}
    <Button label={t('Gửi')} loading={busy} disabled={!ready} onPress={() => void onSubmit({
      answer: answer.trim(),
      ...(confidence ? { confidence } : {}),
      ...(thinking.trim() ? { thinking: thinking.trim() } : {})
    })} />
  </View>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 16, paddingBottom: 32, gap: 12, backgroundColor: colors.background },
  headerAction: { color: colors.danger, fontWeight: '700', fontSize: 16 },
  plan: { gap: 8, padding: 12, marginHorizontal: 16, marginTop: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  planHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  planToggle: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  planTitle: { flex: 1, color: colors.text, fontWeight: '700' },
  goal: { gap: 4 },
  label: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  body: { color: colors.text, fontSize: 16, lineHeight: 23 },
  muted: { color: colors.muted, lineHeight: 20 },
  typingText: { flex: 1, color: colors.muted, lineHeight: 20 },
  placeholder: { color: colors.muted },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  tutorBubble: { alignSelf: 'flex-start', maxWidth: '92%', gap: 6, padding: 12, borderRadius: 16, borderTopLeftRadius: 4, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  question: { borderColor: colors.primary },
  learnerBubble: { alignSelf: 'flex-end', maxWidth: '85%', gap: 2, padding: 12, borderRadius: 16, borderTopRightRadius: 4, backgroundColor: colors.primary },
  learnerText: { color: colors.onPrimary, fontSize: 16, lineHeight: 22 },
  learnerMeta: { color: colors.onPrimary, opacity: 0.8, fontSize: 13, fontWeight: '700' },
  markdown: { gap: 8 },
  bulletRow: { flexDirection: 'row', gap: 6 },
  bold: { fontWeight: '800' },
  italic: { fontStyle: 'italic' },
  code: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 14, backgroundColor: colors.background },
  sources: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sourceChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.primary },
  sourceText: { color: colors.primary, fontWeight: '700' },
  error: { color: colors.danger, lineHeight: 20 },
  typing: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  composer: { gap: 10, padding: 12, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  // Long choices must not push the confidence row and Send off a small screen.
  optionsScroll: { flexGrow: 0, maxHeight: 260 },
  options: { gap: 8 },
  option: { padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  optionSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  optionTextSelected: { color: colors.onPrimary },
  input: { minHeight: 48, maxHeight: 140, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.text, backgroundColor: colors.background, fontSize: 16 },
  confidenceRow: { flexDirection: 'row', gap: 6 },
  confidence: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  confidenceText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  link: { color: colors.primary, fontWeight: '700' },
  modal: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: colors.overlay },
  modalCard: { width: '100%', gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.surface },
  slideImage: { width: '100%', aspectRatio: 16 / 10 }
});
