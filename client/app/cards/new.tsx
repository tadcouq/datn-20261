import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { createCard } from '@/api/cards';
import { Button, Card } from '@/components/ui';
import { CARD_BACK_MAX, CARD_FRONT_MAX } from '@/domain/card-inbox';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { syncCardReviews } from '@/queue/card-review-sync';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** "Tự viết thẻ": a card the learner writes goes straight into the review schedule. */
export default function NewCardScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ weekId: string; slideId?: string; context?: string }>();
  const weekId = one(params.weekId)!;
  const slideId = one(params.slideId);
  const context = one(params.context);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(): Promise<void> {
    setBusy(true);
    try {
      await createCard(weekId, { front: front.trim(), back: back.trim(), ...(slideId ? { slideId } : {}) });
      // Pull the new card into the review cache on this device.
      void syncCardReviews().catch(() => undefined);
      router.back();
    } catch (cause) {
      Alert.alert(t('Chưa lưu được'), cause instanceof Error ? t(cause.message) : t('Vui lòng thử lại.'));
      setBusy(false);
    }
  }

  return <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <Stack.Screen options={{ headerShown: true, title: t('Tự viết thẻ') }} />
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {context ? <Text style={styles.muted}>{context}</Text> : null}
      <Card>
        <Text style={styles.label}>{t('Mặt trước')}</Text>
        <TextInput accessibilityLabel={t('Mặt trước')} value={front} onChangeText={setFront} maxLength={CARD_FRONT_MAX} multiline
          editable={!busy} placeholder={t('Câu hỏi')} placeholderTextColor={colors.muted} style={styles.input} />
        <Text style={styles.label}>{t('Mặt sau')}</Text>
        <TextInput accessibilityLabel={t('Mặt sau')} value={back} onChangeText={setBack} maxLength={CARD_BACK_MAX} multiline
          editable={!busy} placeholder={t('Câu trả lời')} placeholderTextColor={colors.muted} style={[styles.input, styles.tall]} />
        <Text style={styles.muted}>{t('Thẻ bạn tự viết vào lịch ôn ngay, lần ôn đầu là ngày mai.')}</Text>
        <Button label={t('Lưu thẻ')} icon="checkmark" loading={busy} disabled={busy || !front.trim() || !back.trim()} onPress={() => void save()} />
      </Card>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { gap: 12, padding: 16, paddingBottom: 40 },
  label: { color: colors.text, fontWeight: '800' },
  muted: { color: colors.muted, lineHeight: 20 },
  input: { minHeight: 48, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.text, backgroundColor: colors.surface, fontSize: 16 },
  tall: { minHeight: 96, textAlignVertical: 'top' }
});
