import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../theme/theme';
import type { ThemeColors } from '../../theme/colors';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger';

const toneColor = (tone: BadgeTone, colors: ThemeColors): string =>
  tone === 'success' ? colors.primary : tone === 'warning' ? colors.accent : tone === 'danger' ? colors.danger : colors.muted;

/** Small status pill: a coloured dot keeps contrast readable in both themes. */
export function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.badge, { borderColor: colors.border, backgroundColor: colors.background }]}>
      <View style={[styles.dot, { backgroundColor: toneColor(tone, colors) }]} />
      <Text style={[styles.label, { color: colors.text }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { fontSize: 13, fontWeight: '700' }
});
