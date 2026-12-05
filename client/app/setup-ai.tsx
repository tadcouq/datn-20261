import { ScrollView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui';
import { CardAiSection } from '@/features/ai/CardAiSection';
import { StepHeader } from '@/features/onboarding/StepHeader';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { space } from '@/theme/tokens';

export default function SetupAiScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.screen}>
        <StepHeader step={4} title={t("AI soạn thẻ bằng cách nào?")} body={t("Thẻ ôn được soạn từ slide và ảnh chụp. Bạn đổi lại được bất cứ lúc nào trong Cài đặt → AI.")} />
        <CardAiSection />
        <Button label={t("Tiếp tục")} onPress={() => router.replace('/courses/new?onboarding=1' as never)} />
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  screen: { padding: space.xl, gap: space.lg }
});
