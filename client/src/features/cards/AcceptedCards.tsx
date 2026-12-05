import { useState } from 'react';
import { RefreshControl, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { listAllCards, updateCard, type StudyCard } from '../../api/cards';
import { ApiError } from '../../api/http';
import { DataState } from '../../components/DataState';
import { Button, Card, EmptyState } from '../../components/ui';
import { useLocalResource } from '../../components/useLocalResource';
import { CARD_BACK_MAX, CARD_FRONT_MAX, cardEdits, groupInboxByWeek } from '../../domain/card-inbox';
import { t } from '../../i18n/core';
import { useLanguage } from '../../i18n/language';
import { Alert } from '../../platform/alert';
import { syncCardReviews } from '../../queue/card-review-sync';
import { useAppTheme, useThemedStyles } from '../../theme/theme';
import type { ThemeColors } from '../../theme/colors';

const readAccepted = () => listAllCards('ACCEPTED');

/** Cards in the review schedule: fix their text (schedule kept) or drop them (state REJECTED, reviews kept). */
export function AcceptedCards() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { data: cards, setData, loading, error, reload } = useLocalResource<StudyCard[] | null>(readAccepted, null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState({ front: '', back: '' });

  if (!cards) return <DataState loading={loading && !error} message={t('Không tải được danh sách thẻ.')} onRetry={() => void reload()} />;
  if (!cards.length) {
    return <EmptyState icon="rectangle.stack" title={t('Chưa có thẻ đã duyệt')} message={t('Thẻ bạn duyệt sẽ ở đây để sửa hoặc bỏ khỏi lịch ôn.')} />;
  }
  const list = cards;

  async function save(card: StudyCard, input: { action: 'ACCEPT' | 'REJECT'; front?: string; back?: string }): Promise<void> {
    setBusyId(card.id);
    try {
      const updated = await updateCard(card.id, input);
      setData(input.action === 'REJECT' ? list.filter((item) => item.id !== card.id) : list.map((item) => item.id === card.id ? updated : item));
      setEditingId(null);
      // The review cache on the device follows the server: edited text, dropped card.
      void syncCardReviews().catch(() => undefined);
    } catch (cause) {
      Alert.alert(t('Chưa lưu được'), cause instanceof ApiError ? t(cause.message) : t('Vui lòng thử lại.'));
    } finally {
      setBusyId(null);
    }
  }

  function saveEdit(card: StudyCard): void {
    const front = draftText.front.trim();
    const back = draftText.back.trim();
    if (!front || !back) {
      Alert.alert(t('Thiếu nội dung'), t('Mặt trước và mặt sau đều không được để trống.'));
      return;
    }
    const edits = cardEdits(card, front, back);
    if (!edits) { setEditingId(null); return; }
    void save(card, { action: 'ACCEPT', ...edits });
  }

  function confirmDrop(card: StudyCard): void {
    Alert.alert(t('Bỏ thẻ khỏi lịch ôn?'), t('Thẻ sẽ không xuất hiện khi ôn nữa. Lịch sử ôn của thẻ vẫn được giữ.'), [
      { text: t('Hủy'), style: 'cancel' },
      { text: t('Bỏ thẻ'), style: 'destructive', onPress: () => void save(card, { action: 'REJECT' }) }
    ]);
  }

  function renderCard(card: StudyCard) {
    const editing = editingId === card.id;
    const busy = busyId === card.id;
    return <Card style={styles.card}>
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
            <Button label={t('Lưu')} icon="checkmark" loading={busy} disabled={busyId !== null} onPress={() => saveEdit(card)} style={styles.flex} />
          </>
          : <>
            <Button label={t('Bỏ thẻ')} icon="xmark" variant="ghost" disabled={busyId !== null} onPress={() => confirmDrop(card)} style={styles.flex} />
            <Button label={t('Sửa')} icon="pencil" variant="outline" loading={busy} disabled={busyId !== null}
              onPress={() => { setEditingId(card.id); setDraftText({ front: card.front, back: card.back }); }} style={styles.flex} />
          </>}
      </View>
    </Card>;
  }

  return <SectionList
    style={styles.flex}
    contentContainerStyle={styles.content}
    sections={groupInboxByWeek(list, []).map((section) => ({ ...section, data: section.cards }))}
    keyExtractor={(card) => card.id}
    stickySectionHeadersEnabled={false}
    keyboardShouldPersistTaps="handled"
    automaticallyAdjustKeyboardInsets
    refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} tintColor={colors.primary} />}
    renderSectionHeader={({ section }) => <View style={styles.header}>
      <Text style={styles.headerTitle}>{section.week.course.title} · {section.week.title}</Text>
      <Text style={styles.muted}>{t('{0} thẻ đang ôn', { 0: section.cards.length })}</Text>
    </View>}
    renderItem={({ item }) => renderCard(item)}
  />;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  content: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 12, padding: 16 },
  header: { gap: 4, paddingTop: 8 },
  headerTitle: { color: colors.text, fontSize: 20, fontWeight: '900' },
  card: { gap: 10 },
  front: { color: colors.text, fontSize: 18, fontWeight: '800', lineHeight: 24 },
  body: { color: colors.text, fontSize: 16, lineHeight: 22 },
  quote: { color: colors.muted, fontStyle: 'italic', lineHeight: 20 },
  muted: { color: colors.muted },
  label: { color: colors.text, fontWeight: '800' },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, color: colors.text, fontSize: 16 },
  inputTall: { minHeight: 96, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 }
});
