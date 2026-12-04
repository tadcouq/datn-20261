import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAppTheme } from '../theme/theme';

export function SettingsBackButton({ fallback }: { fallback: '/(tabs)/today' | '/settings' | '/login' | '/ai' }) {
  useLanguage();
  const router = useRouter();
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("Quay lại")}
      hitSlop={8}
      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8, paddingRight: 12 }}
      onPress={() => router.canGoBack() ? router.back() : router.replace(fallback)}
    >
      <View accessible={false} style={{ width: 18, height: 20, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 9, height: 9, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: colors.primary, transform: [{ rotate: '45deg' }] }} />
      </View>
      <Text style={{ color: colors.primary, fontSize: 16, lineHeight: 22, fontWeight: '500' }}>{t('Quay lại')}</Text>
    </Pressable>
  );
}
