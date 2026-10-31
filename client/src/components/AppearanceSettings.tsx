import { Alert } from '@/platform/alert';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

/** Language + theme pickers; usable before sign-in because both only touch local settings. */
export function AppearanceSettings() {
  const { language, setLanguage } = useLanguage();
  const [languageBusy, setLanguageBusy] = useState(false);
  const { colors, mode, setMode } = useAppTheme();
  const [themeBusy, setThemeBusy] = useState(false);
  const styles = useThemedStyles(createStyles);
  return <>
    <View style={styles.card}>
      <Text style={styles.title}>{t('Ngôn ngữ')}</Text>
      <View style={styles.options}>
        {(['vi', 'en'] as const).map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: language === value }} disabled={languageBusy} style={[styles.option, language === value && { borderColor: colors.primary, backgroundColor: colors.background }]} onPress={() => {
          setLanguageBusy(true);
          void setLanguage(value).catch((error) => Alert.alert(t('Chưa hoàn tất'), error instanceof Error ? t(error.message) : t('Vui lòng thử lại.'))).finally(() => setLanguageBusy(false));
        }}><Text style={{ color: language === value ? colors.primary : colors.text }}>{value === 'vi' ? 'Tiếng Việt' : 'English'}</Text></Pressable>)}
      </View>
    </View>
    <View style={styles.card}>
      <Text style={styles.title}>{t("Giao diện")}</Text>
      <View style={styles.options}>
        {(['system', 'light', 'dark'] as const).map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: mode === value }} disabled={themeBusy} style={[styles.option, mode === value && { borderColor: colors.primary, backgroundColor: colors.background }]} onPress={() => {
          setThemeBusy(true);
          void setMode(value).catch(() => Alert.alert(t("Không lưu được giao diện"), t("Vui lòng thử lại."))).finally(() => setThemeBusy(false));
        }}><Text style={{ color: mode === value ? colors.primary : colors.text }}>{value === 'system' ? t("Hệ thống") : value === 'dark' ? t("Tối") : t("Sáng")}</Text></Pressable>)}
      </View>
    </View>
  </>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: { gap: 14, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  title: { color: colors.text, fontSize: 18, fontWeight: '900' },
  options: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  option: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border }
});
