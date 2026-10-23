import { useRef } from 'react';
import { Pressable, Text } from 'react-native';
import { t } from '../i18n/core';
import { Alert } from '../platform/alert';
import { useAppTheme } from '../theme/theme';

export function WebPhotoPicker({ onPick, disabled }: { onPick: (photo: { uri: string; width: number; height: number }) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const { colors } = useAppTheme();
  return <>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} onChange={(event) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024) {
        Alert.alert(t('Không mở được ảnh'), t('Chọn ảnh JPEG, PNG hoặc WebP tối đa 20 MB.'));
        return;
      }
      const reader = new FileReader();
      const fail = () => Alert.alert(t('Không mở được ảnh'), t('Vui lòng thử lại.'));
      reader.onerror = fail;
      reader.onload = () => {
        const uri = String(reader.result);
        const image = new window.Image();
        image.onerror = fail;
        image.onload = () => onPick({ uri, width: image.naturalWidth, height: image.naturalHeight });
        image.src = uri;
      };
      reader.readAsDataURL(file);
    }} />
    <Pressable accessibilityRole="button" disabled={disabled} onPress={() => input.current?.click()} style={{ minHeight: 48, padding: 12, borderRadius: 12, backgroundColor: colors.surface, justifyContent: 'center' }}>
      <Text style={{ color: colors.primary, fontWeight: '700' }}>{t('Chọn ảnh từ máy')}</Text>
    </Pressable>
  </>;
}
