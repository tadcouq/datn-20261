import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useThemedStyles } from '../theme/theme';
import type { ThemeColors } from '../theme/colors';
import { deviceTimezone } from '../domain/time';
import { checkServerClock } from '../settings/server-clock';
export function TimeSettings() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const [zone, setZone] = useState(deviceTimezone);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof checkServerClock>> | 'unchecked' | 'error'>('unchecked');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') { setZone(deviceTimezone()); setResult('unchecked'); }
    });
    return () => subscription.remove();
  }, []);
  async function check() {
    setBusy(true);
    try {
      setResult(await checkServerClock());
    } catch { setResult('error'); }
    finally { setBusy(false); }
  }
  const message = result === 'unchecked' ? t('Chưa kiểm tra đồng hồ server.')
    : result === 'error' ? t('Không kiểm tra được server. Kiểm tra kết nối rồi thử lại; lịch ôn cục bộ vẫn hoạt động.')
    : t('{0}\nThiết bị {1} khoảng {2} giây so với server (ước tính, mạng {3} ms).\nServer UTC: {4}\nAPI: {5}', {
      0: Math.abs(result.offsetMs) > 60000 ? t('Đồng hồ có thể bị lệch. Bật ngày giờ tự động trên thiết bị và kiểm tra đồng hồ server.') : t('Đồng hồ khớp trong khoảng 1 phút.'),
      1: result.offsetMs >= 0 ? t('chậm') : t('nhanh'),
      2: Math.round(Math.abs(result.offsetMs) / 1000), 3: result.latencyMs, 4: result.timestamp, 5: result.url
    });
  return <View style={styles.card}>
    <Text style={styles.title}>{t("Múi giờ và đồng hồ")}</Text>
    <Text style={styles.text}>{zone}</Text>
    <Text style={styles.text}>{t("Giờ nhắc theo thiết bị. Thời điểm lưu và gửi server dùng UTC; không cần đặt điện thoại cùng múi giờ server. Mở lại app sau khi đổi múi giờ để cập nhật lịch nhắc.")}</Text>
    <Pressable accessibilityRole="button" disabled={busy} style={styles.button} onPress={() => void check()}><Text style={styles.buttonText}>{busy ? t("Đang kiểm tra…") : t("Kiểm tra giờ với server")}</Text></Pressable>
    <Text accessibilityLiveRegion="polite" style={styles.text}>{message}</Text>
  </View>;
}
const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: { gap: 12, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  text: { color: colors.muted, lineHeight: 21 },
  button: { minHeight: 48, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: colors.primary, borderRadius: 12 },
  buttonText: { color: colors.primary, fontWeight: '800' }
});
