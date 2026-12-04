import { useLanguage } from '@/i18n/language';
import { SettingsBackButton } from '@/components/SettingsBackButton';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useState } from 'react';
import { t } from '@/i18n/core';
import { makeCachedCardsDue } from '@/queue/card-review-sync';
import { refreshReviewReminder } from '@/reminders/review-reminder';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { DeveloperSettings } from '@/components/DeveloperSettings';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

export default function DeveloperSettingsScreen() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.screen}>
      <Stack.Screen options={{ headerShown: true, title: t('Máy chủ'), headerBackVisible: false, headerLeft: () => <SettingsBackButton fallback="/settings" /> }} />
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <DeveloperSettings />
        <ReviewTools />
      </ScrollView>
    </SafeAreaView>
  );
}
/** Test helper: accepted cards are first due a day later, which is too slow to try the review flow. */
function ReviewTools() {
  const styles = useThemedStyles(createStyles);
  const [notice, setNotice] = useState('');
  async function makeDue() {
    try {
      const count = await makeCachedCardsDue();
      void refreshReviewReminder().catch(() => undefined);
      setNotice(t('{0} thẻ đã đến hạn. Mở tab Ôn tập để thử.', { 0: count }));
    } catch {
      setNotice(t('Không cập nhật được lịch ôn trên máy.'));
    }
  }
  return <View style={styles.card}>
    <Text style={styles.title}>{t('Ôn thẻ')}</Text>
    <Text style={styles.description}>{t('Đưa mọi thẻ đã duyệt trên máy về đến hạn ngay. Chỉ đổi lịch trên máy; lượt ôn sau đó vẫn được đồng bộ bình thường.')}</Text>
    <Pressable accessibilityRole="button" style={styles.button} onPress={() => void makeDue()}>
      <Text style={styles.buttonText}>{t('Đưa thẻ về đến hạn')}</Text>
    </Pressable>
    {!!notice && <Text accessibilityLiveRegion="polite" style={styles.description}>{notice}</Text>}
  </View>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 16 },
  card: { gap: 12, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  title: { color: colors.text, fontSize: 18, fontWeight: '900' },
  description: { color: colors.muted, lineHeight: 21 },
  button: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.primary, borderRadius: 10 },
  buttonText: { color: colors.primary, fontWeight: '800' }
});
