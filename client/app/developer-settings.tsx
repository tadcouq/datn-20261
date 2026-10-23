import { useLanguage } from '@/i18n/language';
import { SettingsBackButton } from '@/components/SettingsBackButton';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { DeveloperSettings } from '@/components/DeveloperSettings';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

export default function DeveloperSettingsScreen() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.screen}>
      <Stack.Screen options={{ headerShown: true, title: 'Dev mode', headerBackVisible: false, headerLeft: () => <SettingsBackButton fallback="/settings" /> }} />
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <DeveloperSettings />
      </ScrollView>
    </SafeAreaView>
  );
}
const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 16 }
});
