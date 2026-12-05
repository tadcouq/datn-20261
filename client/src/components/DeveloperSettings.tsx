import { Alert } from '@/platform/alert';
import { Icon } from '@/components/ui';
import { t, getLocale } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { DEFAULT_API_URL, getDeveloperSettings, saveDeveloperSettings } from '../settings/developer';
import { checkConnection, normalizeApiUrl, type ConnectionCheck } from '../settings/connection';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

export function DeveloperSettings() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [enabled, setEnabled] = useState(false);
  const [url, setUrl] = useState(DEFAULT_API_URL);
  const [activeUrl, setActiveUrl] = useState(DEFAULT_API_URL);
  const [saved, setSaved] = useState({ enabled: false, apiUrl: DEFAULT_API_URL });
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(true);
  const [checks, setChecks] = useState<ConnectionCheck[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    getDeveloperSettings().then((settings) => {
      setSaved(settings);
      setLoaded(true);
      setEnabled(settings.enabled);
      setUrl(settings.apiUrl);
      setActiveUrl(settings.enabled ? settings.apiUrl : DEFAULT_API_URL);
    }).catch(() => setError('Không đọc được cấu hình. Hãy mở lại Cài đặt.')).finally(() => setBusy(false));
  }, []);
  const dirty = loaded && (enabled !== saved.enabled || url.trim().replace(/\/+$/, '') !== saved.apiUrl);
  async function save() {
    setBusy(true);
    setError('');
    try {
      const changed = await saveDeveloperSettings({ enabled, apiUrl: url });
      const persisted = await getDeveloperSettings();
      setSaved(persisted);
      setEnabled(persisted.enabled);
      setUrl(persisted.apiUrl);
      setActiveUrl(persisted.enabled ? persisted.apiUrl : DEFAULT_API_URL);
      setChecks([]);
      setNotice(changed ? "Đã áp dụng máy chủ mới. Hãy đăng nhập lại." : "Đã lưu cấu hình.");
    } catch (error) { setError(error instanceof Error ? error.message : "Không lưu được cấu hình."); }
    finally { setBusy(false); }
  }
  function confirmSave() {
    try {
      const target = enabled ? normalizeApiUrl(url) : DEFAULT_API_URL;
      if (target === activeUrl) { void save(); return; }
      Alert.alert(t("Đổi máy chủ?"), t("Bạn sẽ đăng xuất khỏi máy chủ hiện tại. Ảnh và lịch ôn cục bộ vẫn giữ lại."), [
        { text: t("Hủy"), style: 'cancel' },
        { text: t("Đổi máy chủ"), style: 'destructive', onPress: () => void save() }
      ]);
    } catch (error) { setError((error as Error).message); }
  }
  async function check() {
    setBusy(true); setError(''); setChecks([]);
    try { setChecks(await checkConnection(enabled ? url : DEFAULT_API_URL)); }
    catch (error) { setError(error instanceof Error ? error.message : "Không kiểm tra được kết nối."); }
    finally { setBusy(false); }
  }
  return <View style={styles.card}>
    <View style={styles.row}>
      <Text style={styles.title}>{t("Dùng máy chủ khác")}</Text>
      <Switch accessibilityLabel={t("Dùng máy chủ khác")} disabled={busy || !loaded} value={enabled} onValueChange={(value) => { setEnabled(value); setChecks([]); setNotice(''); }} />
    </View>
    <Text style={styles.description}>{t("Dùng máy chủ của bạn (LAN, Tailscale hoặc HTTPS) ngay trong bản đã cài. Cấu hình chỉ lưu trên thiết bị này. Sửa địa chỉ sẽ bật tuỳ chọn này; bấm Lưu và áp dụng để đổi máy chủ.")}</Text>
    <Text selectable style={styles.description}>{t("Đang dùng: {0}", { 0: activeUrl })}</Text>
    <>
      <Text style={styles.label}>{t("URL API đầy đủ (bao gồm /v1)")}</Text>
      <TextInput accessibilityLabel="URL API" editable={!busy && loaded} style={styles.input} value={url} onChangeText={(value) => { setUrl(value); setEnabled(true); setChecks([]); setNotice(''); }} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="http://192.168.1.10:3000/v1" placeholderTextColor={colors.muted} />
      <Text style={styles.description}>{t("Dùng IP/tên miền của máy chạy Docker và cổng đã publish. localhost trên điện thoại là chính điện thoại. Chỉ nhập server bạn tin cậy; tài khoản đăng nhập sau đó sẽ được gửi tới URL này.")}</Text>
      <Text style={styles.description}>{t("HTTPS dùng được trên bản live. HTTP có thể bị hệ điều hành chặn; tuỳ chọn này không thay đổi chính sách mạng của bản build.")}</Text>
    </>
    <View style={styles.row}>
      <Pressable accessibilityRole="button" disabled={busy || !dirty} style={[styles.button, (busy || !dirty) && styles.disabled]} onPress={confirmSave}><Text style={styles.buttonText}>{busy ? t("Đang xử lý…") : dirty ? t("Lưu và áp dụng") : t("Đã lưu")}</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={busy} style={styles.button} onPress={() => { setEnabled(false); setUrl(DEFAULT_API_URL); setChecks([]); setNotice(''); }}><Text style={styles.buttonText}>{t("Mặc định")}</Text></Pressable>
    </View>
    {!!notice && <Text accessibilityLiveRegion="polite" style={styles.buttonText}>{t(notice)}</Text>}
    {dirty && <Text style={styles.description}>{t("Có thay đổi chưa lưu.")}</Text>}
    <>
      <Text style={styles.label}>{t("Trạng thái kết nối")}</Text>
      <Pressable accessibilityRole="button" disabled={busy} style={styles.button} onPress={() => void check()}><Text style={styles.buttonText}>{busy ? t("Đang xử lý…") : t("Kiểm tra kết nối")}</Text></Pressable>
      {!checks.length && <Text style={styles.description}>{t("Chưa kiểm tra. Kiểm tra không đăng nhập và không lưu URL.")}</Text>}
      {checks.map((check) => <View key={t(check.name)} style={styles.result}>
        <View style={styles.checkRow}><Icon name={check.ok ? 'checkmark.circle.fill' : 'xmark.circle.fill'} size={18} color={check.ok ? colors.primary : colors.danger} /><Text style={styles.label}>{t(check.name)}: {check.ok ? t("Đã kết nối") : t("Thất bại")}</Text></View>
        <Text selectable style={styles.description}>{check.url}</Text>
        <Text style={styles.description}>{t(check.message)} · {check.latencyMs} ms · {new Date(check.checkedAt).toLocaleTimeString(getLocale())}</Text>
      </View>)}
      <Text style={styles.description}>{t("Kiểm tra HTTP, chờ tối đa 5 giây. Nếu lỗi mạng, kiểm tra IP, cổng Docker, firewall, TLS và quyền mạng nội bộ. Kết quả database do API xác nhận; chưa kiểm tra Redis hoặc kho ảnh.")}</Text>
    </>
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>}
  </View>;
}
const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: { gap: 14, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  title: { color: colors.text, fontSize: 18, fontWeight: '900' },
  label: { color: colors.text, fontWeight: '800' },
  description: { color: colors.muted, lineHeight: 21 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, color: colors.text, minHeight: 48 },
  button: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.primary, borderRadius: 10 },
  buttonText: { color: colors.primary, fontWeight: '800' },
  result: { gap: 4, borderTopWidth: 1, borderColor: colors.border, paddingTop: 12 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  disabled: { opacity: 0.45 },
  error: { color: colors.danger }
});
