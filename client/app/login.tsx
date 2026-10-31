import { login } from '@/api/auth';
import { ApiError } from '@/api/http';
import { publishAuthState } from '@/auth/auth-state';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import type { ThemeColors } from '@/theme/colors';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function LoginScreen() {
  useLanguage();
  const router = useRouter();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!email.trim() || !password) {
      setError(t('Nhập email và mật khẩu để tiếp tục.'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await login(email.trim(), password);
      publishAuthState(true);
      router.replace('/(tabs)/capture');
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : t('Không thể đăng nhập lúc này.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.container}
      >
        <View style={styles.intro}>
          <Text style={styles.eyebrow}>{t('STUDYSNAP')}</Text>
          <Text style={styles.title}>{t('Đăng nhập để học cùng slide')}</Text>
          <Text style={styles.subtitle}>
            {t('Môn học, tài liệu và thẻ ôn tập của bạn được bảo vệ trong tài khoản.')}
          </Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>{t('Email')}</Text>
          <TextInput
            autoCapitalize="none"
            autoComplete="email"
            editable={!submitting}
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={colors.muted}
            style={styles.input}
            value={email}
          />
          <Text style={styles.label}>{t('Mật khẩu')}</Text>
          <TextInput
            autoCapitalize="none"
            autoComplete="current-password"
            editable={!submitting}
            onChangeText={setPassword}
            onSubmitEditing={() => void submit()}
            placeholder={t('Mật khẩu')}
            placeholderTextColor={colors.muted}
            secureTextEntry
            style={styles.input}
            value={password}
          />
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <Pressable
            accessibilityRole="button"
            disabled={submitting}
            onPress={() => void submit()}
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed, submitting && styles.buttonDisabled]}
          >
            {submitting ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.buttonText}>{t('Đăng nhập')}</Text>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1, justifyContent: 'center', padding: 24, gap: 40 },
  intro: { gap: 10 },
  eyebrow: { color: colors.primary, fontSize: 13, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: colors.text, fontSize: 32, fontWeight: '800', lineHeight: 39 },
  subtitle: { color: colors.muted, fontSize: 16, lineHeight: 24 },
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
  buttonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' }
});
