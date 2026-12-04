import { StyleSheet, Text, View } from 'react-native';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { font, radius, space } from '@/theme/tokens';

export const SETUP_STEPS = 5;

/** Progress for the first-run setup: 1 welcome, 2 server, 3 sign in, 4 AI, 5 first course. */
export function StepHeader({ step, title, body }: { step: number; title: string; body?: string }) {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.header}>
      <View
        style={styles.dots}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t("Bước {0} trên {1}", { 0: step, 1: SETUP_STEPS })}
        accessibilityValue={{ min: 1, max: SETUP_STEPS, now: step }}
      >
        {Array.from({ length: SETUP_STEPS }, (_, index) => (
          <View key={index} style={[styles.dot, index < step && styles.dotDone, index === step - 1 && styles.dotCurrent]} />
        ))}
      </View>
      <Text style={styles.stepLabel}>{t("Bước {0}/{1}", { 0: step, 1: SETUP_STEPS })}</Text>
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  header: { gap: space.sm },
  dots: { flexDirection: 'row', gap: space.xs },
  dot: { flex: 1, height: 4, borderRadius: radius.sm, backgroundColor: colors.border },
  dotDone: { backgroundColor: colors.primary },
  dotCurrent: { backgroundColor: colors.accent },
  stepLabel: { color: colors.muted, fontSize: font.caption, fontWeight: '700' },
  title: { color: colors.text, fontSize: 26, fontWeight: '800' },
  body: { color: colors.muted, fontSize: font.body, lineHeight: 22 }
});
