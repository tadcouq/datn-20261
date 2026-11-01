import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ReactNode } from 'react';
import { useAppTheme } from '../../theme/theme';
import { Icon, type IconName } from './Icon';

/** Tappable row: leading icon, title/subtitle, optional trailing content and a chevron. */
export function ListRow({ title, subtitle, icon, trailing, onPress }: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  trailing?: ReactNode;
  onPress?: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.background }]}
    >
      {icon && <View style={[styles.iconBox, { backgroundColor: colors.background }]}>
        <Icon name={icon} size={20} color={colors.primary} />
      </View>}
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        {subtitle && <Text style={[styles.subtitle, { color: colors.muted }]}>{subtitle}</Text>}
      </View>
      {trailing}
      {onPress && <Icon name="chevron.right" size={14} color={colors.muted} weight="semibold" />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderRadius: 12 },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: '700' },
  subtitle: { fontSize: 14, lineHeight: 20 }
});
