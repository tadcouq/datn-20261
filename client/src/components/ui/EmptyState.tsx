import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../theme/theme';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';

export function EmptyState({ icon, title, message, action }: {
  icon: IconName;
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void; icon?: IconName };
}) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.iconCircle, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Icon name={icon} size={36} color={colors.primary} />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
      {message && <Text style={[styles.message, { color: colors.muted }]}>{message}</Text>}
      {action && <Button label={action.label} icon={action.icon} onPress={action.onPress} style={styles.action} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 28 },
  iconCircle: { width: 80, height: 80, borderRadius: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  message: { maxWidth: 420, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  action: { marginTop: 8, minWidth: 200 }
});
