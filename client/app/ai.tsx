import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import { getAiRuntimes, type AiRuntimes } from '@/api/tutor';
import { SettingsBackButton } from '@/components/SettingsBackButton';
import { serverOcrAvailable } from '@/domain/ai-choices';
import { AiOption, CardAiSection } from '@/features/ai/CardAiSection';
import { TutorSetting } from '@/features/tutor/TutorSetting';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { getOcrMode, saveOcrMode, type OcrMode } from '@/settings/ocr-mode';
import { useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { font, radius, space } from '@/theme/tokens';

/** One place for everything AI does, grouped by the job it does for the learner. */
export default function AiScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const [ocrMode, setOcrMode] = useState<OcrMode>('APPLE_VISION');
  const [runtimes, setRuntimes] = useState<AiRuntimes | null>(null);

  useFocusEffect(useCallback(() => {
    void getOcrMode().then(setOcrMode).catch(() => undefined);
    void getAiRuntimes().then(setRuntimes).catch(() => setRuntimes(null));
  }, []));

  const chooseOcr = (mode: OcrMode) => {
    setOcrMode(mode);
    void saveOcrMode(mode).catch(() => Alert.alert(t('Chưa lưu được'), t('Vui lòng thử lại.')));
  };
  const serverOcr = serverOcrAvailable(runtimes);

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Stack.Screen options={{ headerShown: true, title: t('AI'), headerBackVisible: false, headerLeft: () => <SettingsBackButton fallback="/settings" /> }} />

      <Section title={t('Soạn thẻ ôn')} body={t('AI đọc chữ trên slide và ảnh chụp rồi soạn thẻ nháp để bạn duyệt.')}>
        <CardAiSection />
      </Section>

      <Section title={t('Đọc chữ trong ảnh')} body={t('Khi bạn chụp bài, chữ trong ảnh được đọc ra để tìm đúng slide và soạn thẻ.')}>
        <AiOption
          icon="iphone"
          title="Trên iPhone (Apple Vision)"
          body="Ảnh không rời máy, dùng được khi không có mạng."
          selected={ocrMode === 'APPLE_VISION' || !serverOcr}
          onPress={() => chooseOcr('APPLE_VISION')}
        />
        {serverOcr ? (
          <AiOption
            icon="server.rack"
            title="Máy chủ (Claude)"
            body="Ảnh được gửi lên máy chủ, đọc xong thì bỏ, không lưu. Đọc chữ viết tay và công thức tốt hơn."
            selected={ocrMode === 'CLAUDE_CLI'}
            onPress={() => chooseOcr('CLAUDE_CLI')}
          />
        ) : (
          <Text style={styles.note}>{t('Đọc bằng máy chủ chỉ có khi máy chủ mở Claude Agent cho bạn và đang sẵn sàng.')}</Text>
        )}
      </Section>

      <Section title={t('Gia sư AI')} body={t('Gia sư luôn chạy trên máy chủ (Claude hoặc Codex do người chạy máy chủ cài), không chạy trên iPhone và không dùng khoá API của bạn.')}>
        <TutorSetting />
        {runtimes && !runtimes.tutor && !runtimes.claudeAgent ? <Text style={styles.note}>{t('Máy chủ này chưa mở gia sư AI cho bạn.')}</Text> : null}
      </Section>
    </ScrollView>
  );
}

function Section({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.section}>
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      <Text style={styles.body}>{body}</Text>
      {children}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { padding: space.lg, gap: space.xl, backgroundColor: colors.background },
  section: { gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  title: { color: colors.text, fontSize: font.title, fontWeight: '800' },
  body: { color: colors.muted, fontSize: font.body, lineHeight: 22 },
  note: { color: colors.muted, fontSize: font.caption, lineHeight: 18 }
});
