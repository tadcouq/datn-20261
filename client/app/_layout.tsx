import { refreshReviewWidget } from '@/widgets/publish';
import { t } from '@/i18n/core';
import { LanguageProvider, useLanguage } from '@/i18n/language';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';
import { Stack, ThemeProvider, DarkTheme, DefaultTheme } from 'expo-router';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getDatabase } from '@/db/database';
import { getSession } from '@/auth/session';
import { processUploadQueue } from '@/queue/upload-queue';
import { processRemoteDeleteQueue } from '@/queue/delete-queue';
import { AppThemeProvider, useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { refreshReviewReminder, supportsReviewNotifications } from '@/reminders/review-reminder';

export default function RootLayout() {
  return <LanguageProvider><AppThemeProvider><RootContent /></AppThemeProvider></LanguageProvider>;
}

function RootContent() {
  useLanguage();
  const { colors, dark } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshReviewReminder().catch(() => undefined);
        void refreshReviewWidget().catch(() => undefined);
      }
    });
    const notificationSubscription = supportsReviewNotifications ? Notifications.addNotificationResponseReceivedListener(() => {
      router.push('/(tabs)/review');
    }) : undefined;
    getDatabase().then(
      async () => {
        setState('ready');
        void refreshReviewWidget().catch(() => undefined);
        void refreshReviewReminder().catch(() => undefined);
        try {
          if (await getSession()) {
            void processUploadQueue().catch(() => undefined);
            void processRemoteDeleteQueue().catch(() => undefined);
          }
        } catch {
          // Local capture/review remains usable when session storage is unavailable.
        }
      },
      () => setState('error')
    );
    return () => { notificationSubscription?.remove(); appStateSubscription.remove(); };
  }, [router]);

  if (state !== 'ready') {
    return (
      <SafeAreaProvider>
        <View style={styles.center}>
          {state === 'loading' ? <ActivityIndicator color={colors.primary} /> : null}
          <Text style={styles.message}>
            {state === 'loading' ? t("Đang chuẩn bị dữ liệu…") : t("Không thể mở dữ liệu cục bộ.")}
          </Text>
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider value={{ ...(dark ? DarkTheme : DefaultTheme), colors: { ...(dark ? DarkTheme : DefaultTheme).colors, background: colors.background, card: colors.surface, text: colors.text, border: colors.border, primary: colors.primary } }}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false, headerStyle: { backgroundColor: colors.surface }, headerTintColor: colors.text, contentStyle: { backgroundColor: colors.background } }} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: colors.background
  },
  message: { color: colors.muted, fontSize: 16 }
});
