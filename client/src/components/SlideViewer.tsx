import type { ReactNode } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n/core';
import { useLanguage } from '../i18n/language';
import { useThemedStyles } from '../theme/theme';
import type { ThemeColors } from '../theme/colors';

export interface SlideView {
  uri: string;
  caption: string;
}

/** One slide, large, over the screen; a tap outside the actions closes it. */
export function SlideViewer({ slide, onClose, children }: { slide: SlideView | null; onClose: () => void; children?: ReactNode }) {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  return <Modal visible={slide !== null} transparent animationType="fade" onRequestClose={onClose}>
    <Pressable style={styles.modal} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Đóng')}>
      {slide ? <View style={styles.card}>
        <Image source={{ uri: slide.uri }} style={styles.image} resizeMode="contain" accessibilityIgnoresInvertColors />
        <Text style={styles.caption}>{slide.caption}</Text>
        {children}
      </View> : null}
    </Pressable>
  </Modal>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  modal: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: colors.overlay },
  card: { width: '100%', gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.surface },
  image: { width: '100%', aspectRatio: 16 / 10 },
  caption: { color: colors.text, fontSize: 15, textAlign: 'center' }
});
