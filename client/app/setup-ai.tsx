import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getAiProvider, saveAiProvider, type AiProviderConfig } from '@/api/ai-provider';
import { Button, Icon, type IconName } from '@/components/ui';
import { describeActiveProvider } from '@/domain/ai-provider';
import { StepHeader } from '@/features/onboarding/StepHeader';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { appleAiAvailability } from '@/platform/apple-llm';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { font, minTouch, radius, space } from '@/theme/tokens';

export default function SetupAiScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [config, setConfig] = useState<AiProviderConfig | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [busy, setBusy] = useState(false);

  // Reload on focus so a key entered on the AI provider screen shows up here.
  useFocusEffect(useCallback(() => {
    void getAiProvider().then(setConfig).catch(() => setConfig(null));
    void appleAiAvailability('ON_DEVICE').then((value) => setAppleAvailable(value.available)).catch(() => setAppleAvailable(false));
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

  const active = describeActiveProvider(config);
  // The server's own provider shows as SYSTEM only while the user has none of their own.
  const systemOffered = config?.source === 'SYSTEM';

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.screen}>
        <StepHeader step={4} title={t("AI soạn thẻ bằng cách nào?")} body={t("Thẻ ôn được soạn từ slide và ảnh chụp. Bạn đổi lại được bất cứ lúc nào trong Cài đặt → AI tạo thẻ.")} />
        {appleAvailable ? (
          <Option
            icon="iphone"
            title={t("Trên máy (Apple Intelligence)")}
            body={t("Miễn phí, chạy ngay trên iPhone, slide không rời máy.")}
            selected={active?.onDevice === true}
            disabled={busy}
            onPress={() => void apply(() => saveAiProvider({ provider: 'APPLE_ON_DEVICE' }))}
          />
        ) : null}
        <Option
          icon="key.fill"
          title={t("Khoá API của tôi")}
          body={t("Anthropic, OpenAI, Gemini, DeepSeek… Nhập khoá ở màn tiếp theo.")}
          selected={active?.source === 'USER' && !active.onDevice}
          disabled={busy}
          onPress={() => router.push('/ai-provider')}
        />
        {systemOffered ? (
          <Option
            icon="server.rack"
            title={t("Để máy chủ lo")}
            body={t("Dùng AI mà người chạy máy chủ đã cài sẵn.")}
            selected
            disabled={busy}
            onPress={() => undefined}
          />
        ) : null}
        <Text style={styles.status} accessibilityLiveRegion="polite">
          {active ? t("Đang dùng: {0}", { 0: active.model ? `${active.name} · ${active.model}` : active.name }) : t("Chưa chọn. Bạn vẫn tự tạo thẻ bằng tay được.")}
        </Text>
        <Button label={t("Tiếp tục")} onPress={() => router.replace('/courses/new?onboarding=1' as never)} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Option({ icon, title, body, selected, disabled, onPress }: {
  icon: IconName; title: string; body: string; selected: boolean; disabled: boolean; onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={`${title}. ${body}`}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.option, selected && styles.optionSelected, pressed && styles.pressed]}
    >
      <Icon name={icon} size={26} color={colors.primary} />
      <View style={styles.flex}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionBody}>{body}</Text>
      </View>
      <Icon name={selected ? 'checkmark.circle.fill' : 'circle'} size={22} color={selected ? colors.primary : colors.muted} />
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  screen: { padding: space.xl, gap: space.lg },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: minTouch, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  optionSelected: { borderColor: colors.primary, borderWidth: 2 },
  pressed: { opacity: 0.7 },
  optionTitle: { color: colors.text, fontSize: font.body, fontWeight: '800' },
  optionBody: { color: colors.muted, fontSize: font.caption, lineHeight: 18, marginTop: 2 },
  status: { color: colors.muted, fontSize: font.body }
});
