import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Icon, type IconName } from '@/components/ui';
import { StepHeader } from '@/features/onboarding/StepHeader';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { checkConnection, normalizeApiUrl } from '@/settings/connection';
import { connectionAdvice, type ConnectionAdvice } from '@/settings/connection-advice';
import { DEFAULT_API_URL, HAS_BUILD_API_URL, getApiBaseUrl, saveDeveloperSettings } from '@/settings/developer';
import { invitedNeedsServerStep } from '@/settings/onboarding';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { font, minTouch, radius, space } from '@/theme/tokens';

type Stage = 'choose' | 'server';
type Check = { state: 'idle' } | { state: 'checking' } | { state: 'done'; url: string; ok: boolean; advice: ConnectionAdvice } | { state: 'invalid'; message: string };

const ADVICE: Record<ConnectionAdvice, string> = {
  connected: 'Kết nối được. Máy chủ và cơ sở dữ liệu đều sẵn sàng.',
  httpBlocked: 'iOS chặn HTTP tới tên miền đầy đủ. Dùng địa chỉ https:// (với Tailscale: chạy scripts/tailscale-https.sh trên máy chủ) hoặc dùng địa chỉ IP.',
  tailscale: 'Không tới được máy chủ. Kiểm tra Tailscale đang bật trên cả iPhone và máy chủ, và máy chủ đang chạy.',
  databaseNotReady: 'Máy chủ đã trả lời nhưng cơ sở dữ liệu chưa sẵn sàng. Đợi vài giây rồi kiểm tra lại.',
  sameNetwork: 'Không tới được máy chủ. Kiểm tra iPhone và máy chủ cùng mạng Wi-Fi, địa chỉ đúng cổng (thường là :3000/v1) và máy chủ đang chạy.'
};

export default function WelcomeScreen() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [stage, setStage] = useState<Stage>('choose');
  const [url, setUrl] = useState('');
  const [check, setCheck] = useState<Check>({ state: 'idle' });

  useEffect(() => { void getApiBaseUrl().then(setUrl).catch(() => setUrl(DEFAULT_API_URL)); }, []);

  const chooseInvited = () => {
    if (invitedNeedsServerStep(HAS_BUILD_API_URL)) setStage('server');
    else router.push('/login');
  };

  const runCheck = async () => {
    let base: string;
    try { base = normalizeApiUrl(url); } catch (cause) {
      setCheck({ state: 'invalid', message: cause instanceof Error ? cause.message : String(cause) });
      return;
    }
    setCheck({ state: 'checking' });
    const result = connectionAdvice(base, await checkConnection(base));
    setCheck({ state: 'done', url: base, ...result });
  };

  const saveAndContinue = async (base: string) => {
    await saveDeveloperSettings({ enabled: base !== DEFAULT_API_URL, apiUrl: base });
    router.push('/login');
  };

  if (stage === 'choose') {
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.screen}>
          <StepHeader step={1} title={t("Chào mừng đến StudySnap")} body={t("Chụp bài giảng, để AI soạn thẻ ôn từ slide, rồi ôn đúng lúc sắp quên. Trước hết, bạn dùng máy chủ nào?")} />
          <Choice icon="desktopcomputer" title={t("Máy chủ của tôi")} body={t("Tôi tự chạy StudySnap trên máy tính hoặc server (LAN, Tailscale hoặc HTTPS).")} onPress={() => setStage('server')} />
          <Choice icon="person.2.fill" title={t("Được bạn bè mời")} body={t("Một người khác chạy máy chủ và tạo tài khoản cho tôi.")} onPress={chooseInvited} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
          <StepHeader step={2} title={t("Địa chỉ máy chủ")} body={t("Nhập địa chỉ API, ví dụ http://192.168.1.16:3000/v1, http://100.x.y.z:3000/v1 (Tailscale) hoặc https://ten-may.ts.net/v1.")} />
          <Text style={styles.label}>{t("Địa chỉ API")}</Text>
          <TextInput
            accessibilityLabel={t("Địa chỉ API")}
            value={url}
            onChangeText={(value) => { setUrl(value); setCheck({ state: 'idle' }); }}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="http://192.168.1.16:3000/v1"
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
          {HAS_BUILD_API_URL && url !== DEFAULT_API_URL ? (
            <Button label={t("Dùng địa chỉ mặc định")} variant="ghost" onPress={() => { setUrl(DEFAULT_API_URL); setCheck({ state: 'idle' }); }} />
          ) : null}
          <Button label={t("Kiểm tra kết nối")} icon="antenna.radiowaves.left.and.right" loading={check.state === 'checking'} onPress={() => void runCheck()} />
          {check.state === 'invalid' ? <Text style={styles.error} accessibilityLiveRegion="polite">{t(check.message)}</Text> : null}
          {check.state === 'done' ? (
            <View style={[styles.result, check.ok ? styles.resultOk : styles.resultBad]} accessibilityLiveRegion="polite">
              <Icon name={check.ok ? 'checkmark.circle.fill' : 'exclamationmark.triangle.fill'} size={22} color={check.ok ? colors.primary : colors.danger} />
              <Text style={styles.resultText}>{t(ADVICE[check.advice])}</Text>
            </View>
          ) : null}
          {check.state === 'done' ? (
            <Button
              label={check.ok ? t("Tiếp tục đăng nhập") : t("Vẫn lưu và tiếp tục")}
              variant={check.ok ? 'primary' : 'outline'}
              onPress={() => void saveAndContinue(check.url)}
            />
          ) : null}
          <Button label={t("Quay lại")} variant="ghost" onPress={() => setStage('choose')} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Choice({ icon, title, body, onPress }: { icon: IconName; title: string; body: string; onPress: () => void }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${body}`} onPress={onPress} style={({ pressed }) => [styles.choice, pressed && styles.pressed]}>
      <Icon name={icon} size={28} color={colors.primary} />
      <View style={styles.flex}>
        <Text style={styles.choiceTitle}>{title}</Text>
        <Text style={styles.choiceBody}>{body}</Text>
      </View>
      <Icon name="chevron.right" size={16} color={colors.muted} />
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  screen: { padding: space.xl, gap: space.lg },
  choice: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: minTouch, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  pressed: { opacity: 0.7 },
  choiceTitle: { color: colors.text, fontSize: font.body, fontWeight: '800' },
  choiceBody: { color: colors.muted, fontSize: font.caption, lineHeight: 18, marginTop: 2 },
  label: { color: colors.text, fontSize: font.body, fontWeight: '700' },
  input: { minHeight: minTouch, paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, color: colors.text, fontSize: font.body },
  error: { color: colors.danger, fontSize: font.body },
  result: { flexDirection: 'row', gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1 },
  resultOk: { borderColor: colors.primary, backgroundColor: colors.surface },
  resultBad: { borderColor: colors.danger, backgroundColor: colors.surface },
  resultText: { flex: 1, color: colors.text, fontSize: font.body, lineHeight: 22 }
});
