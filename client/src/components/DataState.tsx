import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { t } from '../i18n/core';
import { useLanguage } from '../i18n/language';
import { useAppTheme } from '../theme/theme';

export function DataState({ loading, message, onRetry }: { loading: boolean; message: string; onRetry: () => void }) {
  useLanguage();
  const { colors } = useAppTheme();
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, backgroundColor: colors.background }}>
    {loading && <ActivityIndicator color={colors.primary} />}
    <Text accessibilityRole={loading ? undefined : 'alert'} accessibilityLiveRegion="polite" style={{ color: colors.text, textAlign: 'center', fontSize: 16 }}>
      {loading ? t('Đang tải dữ liệu…') : message}
    </Text>
    {!loading && <Pressable accessibilityRole="button" onPress={onRetry} style={{ minHeight: 48, paddingHorizontal: 24, justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primary }}>
      <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>{t('Thử lại')}</Text>
    </Pressable>}
  </View>;
}
