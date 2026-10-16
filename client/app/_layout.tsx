import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getDatabase } from '@/db/database';
import { getSession } from '@/auth/session';
import { processUploadQueue } from '@/queue/upload-queue';
import { processRemoteDeleteQueue } from '@/queue/delete-queue';
import { colors } from '@/theme/colors';
import { refreshReviewReminder } from '@/reminders/review-reminder';

export default function RootLayout() {
  const router = useRouter();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const notificationSubscription = Notifications.addNotificationResponseReceivedListener(() => {
      router.push('/(tabs)/review');
    });
    getDatabase().then(
      async () => {
        setState('ready');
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
    return () => notificationSubscription.remove();
  }, [router]);

  if (state !== 'ready') {
    return (
      <SafeAreaProvider>
        <View style={styles.center}>
          {state === 'loading' ? <ActivityIndicator color={colors.primary} /> : null}
          <Text style={styles.message}>
            {state === 'loading' ? 'Đang chuẩn bị dữ liệu…' : 'Không thể mở dữ liệu cục bộ.'}
          </Text>
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }} />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: colors.background
  },
  message: { color: colors.muted, fontSize: 16 }
});
