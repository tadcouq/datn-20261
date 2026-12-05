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
import { subscribeAuthState } from '@/auth/auth-state';
import { processDeckUploadQueue } from '@/queue/deck-upload-queue';
import { processCaptureQueue } from '@/queue/capture-queue';
import { syncCardReviews } from '@/queue/card-review-sync';
import { processDeviceCardGenerations } from '@/queue/device-card-generation';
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
  const [state, setState] = useState<'loading' | 'authenticated' | 'unauthenticated' | 'error'>('loading');

  useEffect(() => {
    const unsubscribeAuth = subscribeAuthState((authenticated) => {
      setState(authenticated ? 'authenticated' : 'unauthenticated');
      if (authenticated) {
        // Sign-in made paused (401) jobs due again; flush them without waiting for a screen poll.
        void processDeckUploadQueue().catch(() => undefined);
        void processCaptureQueue().catch(() => undefined);
        void syncCardReviews().catch(() => undefined);
        void processDeviceCardGenerations().catch(() => undefined);
      }
    });
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void syncCardReviews().then(() => refreshReviewReminder()).catch(() => undefined);
        void processDeviceCardGenerations().catch(() => undefined);
        void refreshReviewReminder().catch(() => undefined);
        void refreshReviewWidget().catch(() => undefined);
      }
    });
    const notificationSubscription = supportsReviewNotifications ? Notifications.addNotificationResponseReceivedListener(() => {
      router.push('/(tabs)/review');
    }) : undefined;
    getDatabase().then(
      async () => {
        try {
          const session = await getSession();
          setState(session ? 'authenticated' : 'unauthenticated');
          if (session) {
            void refreshReviewWidget().catch(() => undefined);
            void refreshReviewReminder().catch(() => undefined);
            void processDeckUploadQueue().catch(() => undefined);
            void processCaptureQueue().catch(() => undefined);
            void syncCardReviews().then(() => refreshReviewReminder()).catch(() => undefined);
            void processDeviceCardGenerations().catch(() => undefined);
          }
        } catch {
          setState('unauthenticated');
        }
      },
      () => setState('error')
    );
    return () => { unsubscribeAuth(); notificationSubscription?.remove(); appStateSubscription.remove(); };
  }, [router]);

  if (state === 'loading' || state === 'error') {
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
        <Stack screenOptions={{ headerShown: false, headerBackTitle: t('Quay lại'), headerStyle: { backgroundColor: colors.surface }, headerTintColor: colors.text, contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Protected guard={state === 'authenticated'}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="library" />
            <Stack.Screen name="performance" />
            <Stack.Screen name="setup-ai" />
            <Stack.Screen name="developer-settings" />
            <Stack.Screen name="ai" />
            <Stack.Screen name="ai-provider" />
            <Stack.Screen name="courses/new" />
            <Stack.Screen name="courses/[courseId]" />
            <Stack.Screen name="shared/[courseId]" />
            <Stack.Screen name="captures/new" />
            <Stack.Screen name="captures/[captureId]" />
            <Stack.Screen name="tutor/[sessionId]" />
            <Stack.Screen name="tutor/plan/[sessionId]" />
          </Stack.Protected>
          <Stack.Protected guard={state === 'unauthenticated'}>
            <Stack.Screen name="welcome" />
            <Stack.Screen name="login" />
            <Stack.Screen name="auth-settings" />
          </Stack.Protected>
        </Stack>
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
