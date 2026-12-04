import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { deleteAiProvider, getAiProvider, saveAiProvider, type AiProviderConfig } from '@/api/ai-provider';
import { Icon, type IconName } from '@/components/ui';
import { cardAiChoices, type CardAiChoice } from '@/domain/ai-choices';
import { describeActiveProvider } from '@/domain/ai-provider';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { appleAiAvailability } from '@/platform/apple-llm';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { font, minTouch, radius, space } from '@/theme/tokens';

const CHOICE: Record<CardAiChoice, { icon: IconName; title: string; body: string }> = {
  device: { icon: 'iphone', title: 'Trên iPhone (Apple Intelligence)', body: 'Miễn phí, slide không rời máy. Thẻ có thể kém chính xác hơn, nên duyệt kỹ.' },
  server: { icon: 'server.rack', title: 'AI của máy chủ', body: 'Dùng AI mà người chạy máy chủ đã cài sẵn; chữ trên slide được gửi tới AI đó.' },
  key: { icon: 'key.fill', title: 'Khoá API của tôi', body: 'Anthropic, OpenAI, Gemini, DeepSeek… và các tuỳ chọn Apple khác. Mở màn chi tiết.' }
};

/** "Soạn thẻ ôn": the quick choice of who drafts cards, shared by Settings → AI and first-run setup. */
export function CardAiSection() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [config, setConfig] = useState<AiProviderConfig | null>(null);
  const [deviceAvailable, setDeviceAvailable] = useState(false);
  const [busy, setBusy] = useState(false);

  // Reload on focus so a key entered on the detail screen shows up here.
  useFocusEffect(useCallback(() => {
    void getAiProvider().then(setConfig).catch(() => setConfig(null));
    void appleAiAvailability('ON_DEVICE').then((value) => setDeviceAvailable(value.available)).catch(() => setDeviceAvailable(false));
  }, []));

  const apply = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      setConfig(await getAiProvider());
    } catch (cause) {
      Alert.alert(t("Không lưu được lựa chọn"), cause instanceof Error ? t(cause.message) : t("Vui lòng thử lại."));
    } finally {
      setBusy(false);
    }
  };

  const choose = (choice: CardAiChoice) => {
    if (choice === 'key') router.push('/ai-provider');
    else if (choice === 'device') void apply(() => saveAiProvider({ provider: 'APPLE_ON_DEVICE' }));
    // The server's AI applies once the learner's own choice is removed.
    else if (config?.source === 'USER') void apply(() => deleteAiProvider());
  };

  const { options, selected } = cardAiChoices({ config, deviceAvailable });
  const active = describeActiveProvider(config);

  return (
    <View style={styles.section}>
      {options.map((choice) => (
        <AiOption key={choice} {...CHOICE[choice]} selected={selected === choice} disabled={busy} onPress={() => choose(choice)} />
      ))}
      <Text style={styles.status} accessibilityLiveRegion="polite">
        {active ? t("Đang dùng: {0}", { 0: active.model ? `${active.name} · ${active.model}` : active.name }) : t("Chưa chọn. Bạn vẫn tự tạo thẻ bằng tay được.")}
      </Text>
    </View>
  );
}

export function AiOption({ icon, title, body, selected, disabled, onPress }: {
  icon: IconName; title: string; body: string; selected: boolean; disabled?: boolean; onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={`${t(title)}. ${t(body)}`}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.option, selected && styles.optionSelected, pressed && styles.pressed]}
    >
      <Icon name={icon} size={26} color={colors.primary} />
      <View style={styles.flex}>
        <Text style={styles.optionTitle}>{t(title)}</Text>
        <Text style={styles.optionBody}>{t(body)}</Text>
      </View>
      <Icon name={selected ? 'checkmark.circle.fill' : 'circle'} size={22} color={selected ? colors.primary : colors.muted} />
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  section: { gap: space.md },
  flex: { flex: 1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: minTouch, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  optionSelected: { borderColor: colors.primary, borderWidth: 2 },
  pressed: { opacity: 0.7 },
  optionTitle: { color: colors.text, fontSize: font.body, fontWeight: '800' },
  optionBody: { color: colors.muted, fontSize: font.caption, lineHeight: 18, marginTop: 2 },
  status: { color: colors.muted, fontSize: font.body }
});
