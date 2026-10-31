import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { SettingsBackButton } from '@/components/SettingsBackButton';
import { AppearanceSettings } from '@/components/AppearanceSettings';
import { DeveloperSettings } from '@/components/DeveloperSettings';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

/** Settings reachable before sign-in: language, theme and the API server (Dev mode). */
export default function AuthSettingsScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.screen}>
      <Stack.Screen options={{ headerShown: true, title: t("Cài đặt"), headerBackVisible: false, headerLeft: () => <SettingsBackButton fallback="/login" /> }} />
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <AppearanceSettings />
        <DeveloperSettings />
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: 860, alignSelf: 'center', padding: 16, gap: 14 }
});
