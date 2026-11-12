import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Alert } from '../platform/alert';
import { deleteAccount, logout } from '../api/auth';
import { getSession, type Session } from '../auth/session';
import { useThemedStyles } from '../theme/theme';
import type { ThemeColors } from '../theme/colors';

/**
 * Signed-in account: sign out and delete the server account. Both clear the session and the
 * account's cached server data (clearLocalAccountData); the root layout then shows the login gate.
 */
export function AccountSettings() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const [session, setSession] = useState<Session | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState('');

  useEffect(() => {
    let active = true;
    getSession().then((value) => { if (active) setSession(value); }, () => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, []);

  async function signOut(): Promise<void> {
    setBusy(true);
    try {
      await logout();
    } catch (error) {
      Alert.alert(t("Chưa thực hiện được"), error instanceof Error ? t(error.message) : t("Vui lòng thử lại."));
      setBusy(false);
    }
  }

  async function removeAccount(): Promise<void> {
    setBusy(true);
    try {
      await deleteAccount(password);
    } catch (error) {
      Alert.alert(t("Không xóa được tài khoản"), error instanceof Error ? t(error.message) : t("Vui lòng thử lại."));
      setBusy(false);
    }
  }

  return <View style={styles.card}>
    <Text style={styles.title}>{t("Tài khoản")}</Text>
    <View style={styles.row}>
      <View style={styles.flex}>
        <Text style={styles.caption}>{t("Đang đăng nhập")}</Text>
        <Text style={styles.account}>{loadError ? t("Không tải được tài khoản") : session ? session.user.displayName || session.user.email : '…'}</Text>
      </View>
      <Pressable accessibilityRole="button" disabled={busy} style={styles.outlineButton} onPress={() => void signOut()}>
        <Text style={styles.outlineText}>{t("Đăng xuất")}</Text>
      </Pressable>
    </View>
    {deleting ? (
      <View style={styles.dangerCard}>
        <Text style={styles.dangerTitle}>{t("Xóa tài khoản server")}</Text>
        <Text style={styles.caption}>{t("Nhập mật khẩu để xóa vĩnh viễn tài khoản cùng môn học, tài liệu, ảnh chụp và thẻ trên server. Thư viện ảnh cũ trên máy vẫn được giữ.")}</Text>
        <TextInput
          accessibilityLabel={t("Mật khẩu xác nhận")}
          value={password}
          onChangeText={setPassword}
          placeholder={t("Mật khẩu xác nhận")}
          secureTextEntry
          editable={!busy}
          style={styles.input}
        />
        <View style={styles.row}>
          <Pressable accessibilityRole="button" style={[styles.smallButton, styles.cancelButton]} disabled={busy} onPress={() => { setDeleting(false); setPassword(''); }}>
            <Text style={styles.cancelText}>{t("Hủy")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            style={[styles.smallButton, styles.dangerButton, (!password || busy) && styles.disabled]}
            disabled={!password || busy}
            onPress={() => void removeAccount()}
          >
            <Text style={styles.dangerButtonText}>{t("Xóa vĩnh viễn")}</Text>
          </Pressable>
        </View>
      </View>
    ) : (
      <Pressable accessibilityRole="button" disabled={busy} style={styles.deleteLink} onPress={() => setDeleting(true)}>
        <Text style={styles.deleteLinkText}>{t("Xóa tài khoản server")}</Text>
      </Pressable>
    )}
  </View>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: { gap: 12, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  caption: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  account: { color: colors.text, fontSize: 17, fontWeight: '700' },
  outlineButton: { minHeight: 48, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.primary },
  outlineText: { color: colors.primary, fontWeight: '800' },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, color: colors.text, backgroundColor: colors.surface },
  dangerCard: { gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.danger },
  dangerTitle: { color: colors.danger, fontSize: 17, fontWeight: '800' },
  smallButton: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 12 },
  cancelButton: { borderWidth: 1, borderColor: colors.border },
  cancelText: { color: colors.text, fontWeight: '800' },
  dangerButton: { backgroundColor: colors.danger },
  dangerButtonText: { color: colors.onPrimary, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  deleteLink: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-end' },
  deleteLinkText: { color: colors.danger, fontWeight: '700' }
});
