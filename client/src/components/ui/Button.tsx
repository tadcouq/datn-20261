import { ActivityIndicator, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { useAppTheme } from '../../theme/theme';
import type { ThemeColors } from '../../theme/colors';
import { Icon, type IconName } from './Icon';

export type ButtonVariant = 'primary' | 'outline' | 'danger' | 'ghost';

function paletteOf(variant: ButtonVariant, colors: ThemeColors) {
  switch (variant) {
    case 'primary': return { background: colors.primary, pressed: colors.primaryPressed, border: colors.primary, text: colors.onPrimary };
    case 'outline': return { background: 'transparent', pressed: colors.background, border: colors.primary, text: colors.primary };
    case 'danger': return { background: 'transparent', pressed: colors.background, border: colors.danger, text: colors.danger };
    case 'ghost': return { background: 'transparent', pressed: colors.background, border: 'transparent', text: colors.primary };
  }
}

export function Button({ label, onPress, variant = 'primary', icon, loading = false, disabled = false, accessibilityLabel, style }: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  const palette = paletteOf(variant, colors);
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: pressed ? palette.pressed : palette.background, borderColor: palette.border },
        inactive && styles.inactive,
        style
      ]}
    >
      {loading
        ? <ActivityIndicator color={palette.text} />
        : <>
          {icon && <Icon name={icon} size={18} color={palette.text} />}
          <Text style={[styles.label, { color: palette.text }]} numberOfLines={1}>{label}</Text>
        </>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18, borderRadius: 12, borderWidth: 1 },
  inactive: { opacity: 0.5 },
  label: { fontSize: 16, fontWeight: '700' }
});
