import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { getAiProvider, type AiProviderConfig } from '@/api/ai-provider';
import { generateCards, generateSlideCards, listCardGenerations, listCards, updateCard, type CardGeneration, type StudyCard } from '@/api/cards';
import { ApiError } from '@/api/http';
import { DataState } from '@/components/DataState';
import { Button, Card, EmptyState, Icon, StatusBadge } from '@/components/ui';
import { useLocalResource } from '@/components/useLocalResource';
import { AcceptedCards } from '@/features/cards/AcceptedCards';
import { aiErrorMessage, describeActiveProvider, isProviderSetupError } from '@/domain/ai-provider';
import { CARD_BACK_MAX, CARD_FRONT_MAX, cardEdits, groupInboxByWeek, isGenerationActive, shouldPoll } from '@/domain/card-inbox';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { processDeviceCardGenerations } from '@/queue/device-card-generation';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

interface Inbox { cards: StudyCard[]; generations: CardGeneration[]; provider: AiProviderConfig | null }

const POLL_MS = 3000;

/** Drafts to review, or the accepted cards already in the review schedule. */
export default function CardsScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const [view, setView] = useState<'DRAFT' | 'ACCEPTED'>('DRAFT');
  return <View style={styles.screen}>
    <View style={styles.segment}>
      <Button label={t('Nháp')} variant={view === 'DRAFT' ? 'primary' : 'outline'} onPress={() => setView('DRAFT')} style={styles.flex} />
      <Button label={t('Đã duyệt')} variant={view === 'ACCEPTED' ? 'primary' : 'outline'} onPress={() => setView('ACCEPTED')} style={styles.flex} />
    </View>
    {view === 'DRAFT' ? <DraftInbox /> : <AcceptedCards />}
  </View>;
}

/** Draft inbox across Weeks: AI drafts wait here for Accept, Edit + Accept or Reject. */
function DraftInbox() {
  useLanguage();
  const router = useRouter();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const read = useCallback(async (): Promise<Inbox> => {
    // The provider line is informational; failing to load it must not hide the drafts.
    const [cards, generations, provider] = await Promise.all([
      listCards({ state: 'DRAFT' }), listCardGenerations(), getAiProvider().catch(() => null)
    ]);
    // On-device jobs wait for this iPhone; the next poll picks up the drafts it submits.
    void processDeviceCardGenerations(generations).catch(() => undefined);
    return { cards, generations, provider };
  }, []);
  const { data, setData, loading, error, reload } = useLocalResource<Inbox | null>(read, null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState({ front: '', back: '' });

  const polling = data ? shouldPoll(data.generations) : false;
  useEffect(() => {
    if (!polling) return;
    const timer = setInterval(() => {
      void read().then(setData).catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [polling, read, setData]);

  if (!data) {
    return <DataState loading={loading && !error} message={t('Không tải được danh sách thẻ.')} onRetry={() => void reload()} />;
  }
  const inbox = data;
  const sections = groupInboxByWeek(inbox.cards, inbox.generations)
    .map((section) => ({ ...section, data: section.cards }));

  const active = describeActiveProvider(inbox.provider);
  const footer = <Pressable
    accessibilityRole="button"
    accessibilityHint={t('Mở cài đặt AI provider')}
    onPress={() => router.push('/ai-provider')}
    style={styles.footer}
  >
    <Icon name="sparkles" size={16} color={active ? colors.primary : colors.danger} />
    <Text numberOfLines={1} style={[styles.footerText, !active && { color: colors.danger }]}>
      {active
        ? active.onDevice
          ? active.model === 'Private Cloud'
            ? t('Tạo thẻ bằng Apple Intelligence · Private Cloud')
            : t('Tạo thẻ bằng Apple Intelligence · trên máy')
          : t('Tạo thẻ bằng {name} · {model} ({source})', {
            name: t(active.name), model: active.model,
            source: active.source === 'USER' ? t('key của bạn') : t('mặc định của máy chủ')
          })
        : t('Chưa có AI provider — chạm để cài đặt')}
    </Text>
    <Icon name="chevron.right" size={14} color={colors.muted} />
  </Pressable>;

  if (!sections.length) {
    return <View style={styles.screen}>
      <View style={styles.flex}><EmptyState
      icon="rectangle.stack"
      title={t('Chưa có thẻ nháp nào')}
      message={t('Sau khi bạn xác nhận ảnh chụp thuộc slide nào, AI sẽ tạo thẻ nháp ở đây để bạn duyệt, sửa hoặc bỏ.')}
      action={{ label: t('Mở Môn học'), icon: 'books.vertical', onPress: () => router.push('/(tabs)/courses') }}
    /></View>
      {footer}
    </View>;
  }

  function showError(cause: unknown): void {
    if (cause instanceof ApiError && cause.code === 'CARD_INVALID_TRANSITION') {
      Alert.alert(t('Thẻ đã được xử lý'), t('Thẻ này đã được duyệt hoặc bỏ ở nơi khác.'));
      void reload();
      return;
    }
    Alert.alert(t('Chưa lưu được'), cause instanceof ApiError ? t(aiErrorMessage(cause.code)) : t('Vui lòng thử lại.'));
  }

  async function decide(card: StudyCard, action: 'ACCEPT' | 'REJECT', edits: { front?: string; back?: string } | null = null): Promise<void> {
    setBusyId(card.id);
    try {
      await updateCard(card.id, { action, ...edits });
      setData({ ...inbox, cards: inbox.cards.filter((item) => item.id !== card.id) });
      if (editingId === card.id) setEditingId(null);
    } catch (cause) {
      showError(cause);
    } finally {
      setBusyId(null);
    }
  }

  function startEdit(card: StudyCard): void {
    setEditingId(card.id);
    setDraftText({ front: card.front, back: card.back });
  }

  function saveEdit(card: StudyCard): void {
    const front = draftText.front.trim();
    const back = draftText.back.trim();
    if (!front || !back) {
      Alert.alert(t('Thiếu nội dung'), t('Mặt trước và mặt sau đều không được để trống.'));
      return;
    }
    void decide(card, 'ACCEPT', cardEdits(card, front, back));
  }

  async function retry(generation: CardGeneration): Promise<void> {
    setBusyId(generation.jobId);
    try {
      const fresh = generation.slideId ? await generateSlideCards(generation.slideId) : await generateCards(generation.captureId!);
      setData({ ...inbox, generations: [fresh, ...inbox.generations.filter((item) => item.jobId !== generation.jobId)] });
    } catch (cause) {
      if (cause instanceof ApiError && isProviderSetupError(cause.code)) {
        router.push('/ai-provider');
        return;
      }
      showError(cause);
    } finally {
      setBusyId(null);
    }
  }

  function renderGeneration(generation: CardGeneration) {
    if (isGenerationActive(generation)) {
      return <Card key={generation.jobId} style={styles.generation}>
        <StatusBadge tone="neutral" label={generation.runsOnDevice ? t('Đang tạo trên iPhone…') : t('AI đang tạo thẻ…')} />
        <Text style={styles.muted}>{generation.slideId
          ? t('Từ slide {n}', { n: generation.slideIndex ?? '?' })
          : t('Từ ảnh chụp lúc {0}', { 0: new Date(generation.takenAt).toLocaleString() })}</Text>
      </Card>;
    }
    const setup = isProviderSetupError(generation.errorCode);
    return <Card key={generation.jobId} style={styles.generation}>
      <StatusBadge tone="danger" label={t('Không tạo được thẻ')} />
      <Text style={styles.body}>{t(aiErrorMessage(generation.errorCode))}</Text>
      <View style={styles.actions}>
        {setup && <Button label={t('Cài đặt AI')} icon="gearshape" variant="outline" onPress={() => router.push('/ai-provider')} style={styles.flex} />}
        <Button label={t('Thử lại')} icon="arrow.clockwise" loading={busyId === generation.jobId} disabled={busyId !== null} onPress={() => void retry(generation)} style={styles.flex} />
      </View>
    </Card>;
  }

  function renderCard(card: StudyCard) {
    const editing = editingId === card.id;
    const busy = busyId === card.id;
    return <Card style={styles.card}>
      {card.flag === 'SUSPECT' && <StatusBadge tone="warning" label={t('Cần kiểm tra: trích dẫn không khớp nguồn')} />}
      {card.generator?.startsWith('TUTOR:') && <StatusBadge tone="neutral" label={t('Từ gia sư')} />}
      {editing
        ? <>
          <Text style={styles.label}>{t('Mặt trước')}</Text>
          <TextInput accessibilityLabel={t('Mặt trước')} style={styles.input} multiline maxLength={CARD_FRONT_MAX}
            value={draftText.front} onChangeText={(front) => setDraftText({ ...draftText, front })} />
          <Text style={styles.label}>{t('Mặt sau')}</Text>
          <TextInput accessibilityLabel={t('Mặt sau')} style={[styles.input, styles.inputTall]} multiline maxLength={CARD_BACK_MAX}
            value={draftText.back} onChangeText={(back) => setDraftText({ ...draftText, back })} />
        </>
        : <>
          <Text style={styles.front}>{card.front}</Text>
          <Text style={styles.body}>{card.back}</Text>
        </>}
      {card.sourceQuote ? <Text style={styles.quote}>“{card.sourceQuote}”</Text> : null}
      <View style={styles.actions}>
        {editing
          ? <>
            <Button label={t('Hủy')} variant="ghost" disabled={busy} onPress={() => setEditingId(null)} style={styles.flex} />
            <Button label={t('Lưu và duyệt')} icon="checkmark" loading={busy} disabled={busyId !== null} onPress={() => saveEdit(card)} style={styles.flex} />
          </>
          : <>
            <Button label={t('Bỏ')} icon="xmark" variant="ghost" disabled={busyId !== null} onPress={() => void decide(card, 'REJECT')} style={styles.flex} />
            <Button label={t('Sửa')} icon="pencil" variant="outline" disabled={busyId !== null} onPress={() => startEdit(card)} style={styles.flex} />
            <Button label={t('Duyệt')} icon="checkmark" loading={busy} disabled={busyId !== null} onPress={() => void decide(card, 'ACCEPT')} style={styles.flex} />
          </>}
      </View>
    </Card>;
  }

  return <View style={styles.screen}><SectionList
    style={styles.flex}
    contentContainerStyle={styles.content}
    sections={sections}
    keyExtractor={(card) => card.id}
    stickySectionHeadersEnabled={false}
    keyboardShouldPersistTaps="handled"
    automaticallyAdjustKeyboardInsets
    refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} tintColor={colors.primary} />}
    renderSectionHeader={({ section }) => <View style={styles.header}>
      <Text style={styles.headerTitle}>{section.week.course.title} · {section.week.title}</Text>
      {section.cards.length > 0 && <Text style={styles.muted}>{t('{0} thẻ nháp', { 0: section.cards.length })}</Text>}
      {section.generations.map(renderGeneration)}
    </View>}
    renderItem={({ item }) => renderCard(item)}
  />{footer}</View>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 12, padding: 16 },
  segment: { flexDirection: 'row', gap: 8, width: '100%', maxWidth: 860, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 12 },
  header: { gap: 8, paddingTop: 8 },
  headerTitle: { color: colors.text, fontSize: 20, fontWeight: '900' },
  card: { gap: 10 },
  generation: { gap: 8 },
  front: { color: colors.text, fontSize: 18, fontWeight: '800', lineHeight: 24 },
  body: { color: colors.text, fontSize: 16, lineHeight: 22 },
  quote: { color: colors.muted, fontStyle: 'italic', lineHeight: 20 },
  muted: { color: colors.muted },
  label: { color: colors.text, fontWeight: '800' },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, color: colors.text, fontSize: 16 },
  inputTall: { minHeight: 96, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  footer: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16, paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.surface
  },
  footerText: { flex: 1, color: colors.muted, fontSize: 13, fontWeight: '600' }
});
