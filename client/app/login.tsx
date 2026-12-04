import { login, register } from '@/api/auth';
import { Icon } from '@/components/ui';
import { ApiError } from '@/api/http';
import { publishAuthState } from '@/auth/auth-state';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { getApiBaseUrl } from '@/settings/developer';
import type { ThemeColors } from '@/theme/colors';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import { useFocusEffect, useRouter } from 'expo-router';
import { isOnboardingDone, markOnboardingPending } from '@/settings/onboarding';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type Mode = 'login' | 'register';

export function validateAuthForm(
  mode: Mode,
  form: { displayName: string; email: string; password: string; confirm: string }
): string | null {
  if (mode === 'register' && !form.displayName.trim()) return 'Nhập tên hiển thị.';
  if (!form.email.trim() || !form.password) return 'Nhập email và mật khẩu để tiếp tục.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return 'Email không hợp lệ.';
  if (form.password.length < 8 || form.password.length > 128) return 'Mật khẩu cần từ 8 đến 128 ký tự.';
  if (mode === 'register' && form.password !== form.confirm) return 'Mật khẩu nhập lại không khớp.';
  return null;
}

export default function LoginScreen() {
  useLanguage();
  const router = useRouter();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [mode, setMode] = useState<Mode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverUrl, setServerUrl] = useState('');

  // Re-read after returning from settings, where the server may have changed.
  useFocusEffect(useCallback(() => {
    void getApiBaseUrl().then(setServerUrl).catch(() => setServerUrl(''));
  }, []));

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setConfirm('');
  };

  const submit = async () => {
    const invalid = validateAuthForm(mode, { displayName, email, password, confirm });
    if (invalid) {
      setError(t(invalid));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'register') await register(displayName.trim(), email.trim(), password);
      else await login(email.trim(), password);
      // Decide before publishing: the auth flip can unmount this screen and fall back to index.
      const done = await isOnboardingDone();
      if (!done) await markOnboardingPending();
      publishAuthState(true);
      router.replace(done ? '/(tabs)/today' : '/setup-ai');
    } catch (reason) {
      if (reason instanceof ApiError) setError(reason.message);
      // fetch rejects with TypeError only when the request never got a response.
      else if (reason instanceof TypeError) setError(t('Không kết nối được máy chủ {url}. Kiểm tra mạng hoặc đổi máy chủ trong Cài đặt.', { url: serverUrl }));
      else setError(t('Không lưu được phiên đăng nhập trên máy: {reason}', { reason: reason instanceof Error ? reason.message : String(reason) }));
    } finally {
      setSubmitting(false);
    }
  };

  const registering = mode === 'register';

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <View style={styles.toolbar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Cài đặt')}
            hitSlop={8}
            onPress={() => router.push('/auth-settings')}
            style={({ pressed }) => [styles.settingsButton, pressed && styles.buttonPressed]}
          >
            <View style={styles.settingsRow}><Icon name="gearshape" size={16} color={colors.primary} /><Text style={styles.settingsText}>{t('Cài đặt')}</Text></View>
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.container}>
          <View style={styles.intro}>
            <Text style={styles.eyebrow}>{t('STUDYSNAP')}</Text>
            <Text style={styles.title}>{registering ? t('Tạo tài khoản StudySnap') : t('Đăng nhập để học cùng slide')}</Text>
            <Text style={styles.subtitle}>
              {t('Môn học, tài liệu và thẻ ôn tập của bạn được bảo vệ trong tài khoản.')}
            </Text>
          </View>

          <View accessibilityRole="tablist" style={styles.segment}>
            {(['login', 'register'] as const).map((value) => (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === value }}
                disabled={submitting}
                onPress={() => switchMode(value)}
                style={[styles.segmentItem, mode === value && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, mode === value && styles.segmentTextActive]}>
                  {value === 'login' ? t('Đăng nhập') : t('Tạo tài khoản')}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.form}>
            {registering ? <>
              <Text style={styles.label}>{t('Tên hiển thị')}</Text>
              <TextInput
                accessibilityLabel={t('Tên hiển thị')}
                autoComplete="name"
                editable={!submitting}
                maxLength={100}
                onChangeText={setDisplayName}
                placeholder={t('Tên hiển thị')}
                placeholderTextColor={colors.muted}
                style={styles.input}
                value={displayName}
              />
            </> : null}
            <Text style={styles.label}>{t('Email')}</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              editable={!submitting}
              keyboardType="email-address"
              onChangeText={setEmail}
              accessibilityLabel={t('Email')}
              placeholder="you@example.com"
              placeholderTextColor={colors.muted}
              style={styles.input}
              value={email}
            />
            <Text style={styles.label}>{t('Mật khẩu')}</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete={registering ? 'new-password' : 'current-password'}
              editable={!submitting}
              maxLength={128}
              onChangeText={setPassword}
              onSubmitEditing={registering ? undefined : () => void submit()}
              accessibilityLabel={t('Mật khẩu')}
              placeholder={registering ? t('Tối thiểu 8 ký tự') : t('Mật khẩu')}
              placeholderTextColor={colors.muted}
              secureTextEntry
              style={styles.input}
              value={password}
            />
            {registering ? <>
              <Text style={styles.label}>{t('Nhập lại mật khẩu')}</Text>
              <TextInput
                autoCapitalize="none"
                autoComplete="new-password"
                editable={!submitting}
                maxLength={128}
                accessibilityLabel={t('Nhập lại mật khẩu')}
                onChangeText={setConfirm}
                onSubmitEditing={() => void submit()}
                placeholder={t('Nhập lại mật khẩu')}
                placeholderTextColor={colors.muted}
                secureTextEntry
                style={styles.input}
                value={confirm}
              />
            </> : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <Pressable
              accessibilityRole="button"
              disabled={submitting}
              onPress={() => void submit()}
              style={({ pressed }) => [styles.button, pressed && styles.buttonPressed, submitting && styles.buttonDisabled]}
            >
              {submitting
                ? <ActivityIndicator color={colors.onPrimary} />
                : <Text style={styles.buttonText}>{registering ? t('Tạo tài khoản') : t('Đăng nhập')}</Text>}
            </Pressable>
          </View>

          <Pressable accessibilityRole="button" onPress={() => router.push('/auth-settings')} style={styles.server}>
            <Text style={styles.serverLabel}>{t('Máy chủ')}</Text>
            <Text numberOfLines={1} selectable style={styles.serverUrl}>{serverUrl || '—'}</Text>
            <Text style={styles.serverHint}>{t('Chạm để đổi máy chủ, ngôn ngữ hoặc giao diện')}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  toolbar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingTop: 4 },
  settingsButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  settingsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  settingsText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 28, width: '100%', maxWidth: 560, alignSelf: 'center' },
  intro: { gap: 10 },
  eyebrow: { color: colors.primary, fontSize: 13, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: colors.text, fontSize: 32, fontWeight: '800', lineHeight: 39 },
  subtitle: { color: colors.muted, fontSize: 16, lineHeight: 24 },
  segment: { flexDirection: 'row', padding: 4, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  segmentItem: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  segmentActive: { backgroundColor: colors.primary },
  segmentText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  segmentTextActive: { color: colors.onPrimary },
  form: { gap: 12 },
  label: { color: colors.text, fontSize: 14, fontWeight: '700', marginTop: 4 },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    color: colors.text,
    backgroundColor: colors.surface,
    fontSize: 16
  },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  button: {
    minHeight: 52,
    marginTop: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary
  },
  buttonPressed: { opacity: 0.88 },
  buttonDisabled: { opacity: 0.65 },
  buttonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' },
  server: { gap: 4, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  serverLabel: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  serverUrl: { color: colors.text, fontSize: 14 },
  serverHint: { color: colors.primary, fontSize: 13 }
});
