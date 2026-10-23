import type { ReactNode } from 'react';
import { Image, ScrollView, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../i18n/core';
import { useLanguage } from '../i18n/language';
import { useAppTheme } from '../theme/theme';

export function PhotoFormLayout({ uri, modal = false, children }: { uri?: string; modal?: boolean; children: ReactNode }) {
  useLanguage();
  const { height } = useWindowDimensions();
  const { colors } = useAppTheme();
  return <SafeAreaView edges={modal ? ['top', 'bottom', 'left', 'right'] : ['left', 'right']} style={{ flex: 1, backgroundColor: colors.surface }}>
    <ScrollView
      style={{ flex: 1 }}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ flexGrow: 1, width: '100%', maxWidth: 960, alignSelf: 'center' }}
    >
      {uri && <Image accessible accessibilityLabel={t('Ảnh bài giảng')} source={{ uri }} resizeMode="contain" style={{ width: '100%', height: Math.max(160, Math.min(480, height * 0.45)), backgroundColor: '#101510' }} />}
      {children}
    </ScrollView>
  </SafeAreaView>;
}
