import { DataState } from '@/components/DataState';
import { readGroupScreen, type GroupScreenState } from '@/features/group-screen';
import { Alert } from '@/platform/alert';
import { t, getLocale } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { deleteAccount, login, logout, register } from '@/api/auth';
import {
  createGroup,
  createInvite,
  joinGroup,
  listGroups
} from '@/api/groups';
import { getSession, type Session } from '@/auth/session';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { clearAllServerSyncState } from '@/queue/delete-queue';

export default function GroupsScreen() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [screen, setScreen] = useState<GroupScreenState>({ status: 'loading' });
  const generation = useRef(0);
  const [busy, setBusy] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  const loadGroups = useCallback(async () => {
    const current = ++generation.current;
    setScreen((previous) => 'session' in previous
      ? { status: 'groups-loading', session: previous.session }
      : { status: 'loading' });
    const result = await readGroupScreen({ getSession, listGroups });
    if (current === generation.current) setScreen(result);
  }, []);

  useFocusEffect(useCallback(() => {
    setScreen({ status: 'loading' });
    setDeletingAccount(false);
    setDeletePassword('');
    void loadGroups();
    return () => { generation.current++; };
  }, [loadGroups]));

  function signedOut() {
    generation.current++;
    setScreen({ status: 'signed-out' });
    setDeletePassword('');
    setDeletingAccount(false);
  }

  if (screen.status === 'loading' || screen.status === 'session-error') {
    return <DataState loading={screen.status === 'loading'} message={t("Không đọc được phiên đăng nhập. Vui lòng thử lại.")} onRetry={() => void loadGroups()} />;
  }
  if (!('session' in screen)) {
    return <AuthForm onAuthenticated={(value) => {
      setScreen({ status: 'groups-loading', session: value });
      void loadGroups();
    }} />;
  }
  const session = screen.session;
  const groups = screen.status === 'ready' ? screen.groups : [];

  async function run(action: () => Promise<unknown>, reload = true): Promise<void> {
    setBusy(true);
    try {
      await action();
      if (reload) await loadGroups();
    } catch (error) {
      Alert.alert(t("Chưa thực hiện được"), error instanceof Error ? t(error.message) : t("Vui lòng thử lại."));
    } finally {
      setBusy(false);
    }
  }

  async function removeAccount(): Promise<void> {
    setBusy(true);
    try {
      await deleteAccount(deletePassword);
      await clearAllServerSyncState().catch(() => undefined);
      signedOut();
    } catch (error) {
      Alert.alert(t("Không xóa được tài khoản"), error instanceof Error ? t(error.message) : t("Vui lòng thử lại."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.accountRow}>
        <View>
          <Text style={styles.caption}>{t("Đang đăng nhập")}</Text>
          <Text style={styles.account}>{session.user.displayName || session.user.email}</Text>
        </View>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run(async () => { await logout(); signedOut(); }, false)}>
          <Text style={styles.link}>{t("Đăng xuất")}</Text>
        </Pressable>
      </View>
      {deletingAccount ? (
        <View style={styles.dangerCard}>
          <Text style={styles.dangerTitle}>{t("Xóa tài khoản server")}</Text>
          <Text style={styles.caption}>{t("Nhập mật khẩu để xóa tài khoản, nhóm sở hữu và mọi ảnh đã chia sẻ. Dữ liệu học tập local vẫn được giữ.")}</Text>
          <TextInput
            value={deletePassword}
            onChangeText={setDeletePassword}
            placeholder={t("Mật khẩu xác nhận")}
            secureTextEntry
            style={styles.input}
          />
          <View style={styles.actionRow}>
            <Pressable style={[styles.smallButton, styles.cancelButton]} disabled={busy} onPress={() => { setDeletingAccount(false); setDeletePassword(''); }}>
              <Text style={styles.cancelText}>{t("Hủy")}</Text>
            </Pressable>
            <Pressable
              style={[styles.smallButton, styles.dangerButton, (!deletePassword || busy) && styles.disabled]}
              disabled={!deletePassword || busy}
              onPress={() => void removeAccount()}
            >
              <Text style={styles.primaryText}>{t("Xóa vĩnh viễn")}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable disabled={busy} onPress={() => setDeletingAccount(true)}>
          <Text style={styles.deleteAccountLink}>{t("Xóa tài khoản server")}</Text>
        </Pressable>
      )}

      <GroupAction
        title={t("Tạo nhóm")}
        placeholder={t("Tên nhóm học")}
        button={t("Tạo")}
        disabled={busy}
        onSubmit={(value) => run(() => createGroup(value))}
      />
      <GroupAction
        title={t("Vào nhóm")}
        placeholder={t("Mã mời")}
        button={t("Tham gia")}
        disabled={busy}
        onSubmit={(value) => run(() => joinGroup(value))}
      />

      <Text style={styles.sectionTitle}>{t("Nhóm của bạn")}</Text>
      {screen.status === 'ready' && groups.length === 0 ? <Text style={styles.empty}>{t("Bạn chưa tham gia nhóm nào.")}</Text> : null}
      {(screen.status === 'groups-loading' || screen.status === 'groups-error') && <DataState
        loading={screen.status === 'groups-loading'}
        message={t("Không tải được nhóm. Kiểm tra kết nối rồi thử lại.")}
        onRetry={() => void loadGroups()}
      />}
      {groups.map((group) => (
        <View key={group.id} style={styles.groupCard}>
          <Pressable
            style={styles.groupInfo}
            accessibilityRole="button"
            accessibilityLabel={t("Mở bảng tin nhóm {0}", { 0: group.name })}
            onPress={() => router.push({
              pathname: '/groups/[groupId]',
              params: { groupId: group.id, name: group.name, role: group.role }
            })}
          >
            <Text style={styles.groupName}>{group.name}</Text>
            <Text style={styles.caption}>{t("{0} thành viên · {1}", { 0: group.memberCount, 1: group.role })}</Text>
            <Text style={styles.openFeed}>{t("Mở bảng tin →")}</Text>
          </Pressable>
          {group.role === 'OWNER' ? (
            <Pressable
              style={styles.outlineButton}
              disabled={busy}
              onPress={() => run(async () => {
                const invite = await createInvite(group.id);
                Alert.alert(t("Mã mời"), t("{0}\nHết hạn: {1}", { 0: invite.code, 1: new Date(invite.expiresAt).toLocaleString(getLocale()) }));
              })}
            >
              <Text style={styles.outlineText}>{t("Mời")}</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

function AuthForm({ onAuthenticated }: { onAuthenticated: (session: Session) => void }) {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(): Promise<void> {
    setBusy(true);
    try {
      const session = mode === 'login'
        ? await login(email.trim(), password)
        : await register(displayName.trim(), email.trim(), password);
      onAuthenticated(session);
    } catch (error) {
      Alert.alert(t("Không thể đăng nhập"), error instanceof Error ? t(error.message) : t("Vui lòng thử lại."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={styles.authContainer}>
      <Text style={styles.title}>{mode === 'login' ? t("Đăng nhập để dùng nhóm") : t("Tạo tài khoản")}</Text>
      <Text style={styles.description}>{t("Camera, thư viện và ôn tập vẫn hoạt động khi chưa đăng nhập.")}</Text>
      {mode === 'register' ? (
        <TextInput accessibilityLabel={t("Tên hiển thị")} value={displayName} onChangeText={setDisplayName} placeholder={t("Tên hiển thị")} style={styles.input} />
      ) : null}
      <TextInput
        accessibilityLabel="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="Email"
        keyboardType="email-address"
        autoCapitalize="none"
        style={styles.input}
      />
      <TextInput
        accessibilityLabel={t("Mật khẩu tối thiểu 8 ký tự")}
        value={password}
        onChangeText={setPassword}
        placeholder={t("Mật khẩu tối thiểu 8 ký tự")}
        secureTextEntry
        style={styles.input}
      />
      <Pressable accessibilityRole="button" style={[styles.primaryButton, busy && styles.disabled]} onPress={submit} disabled={busy}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{mode === 'login' ? t("Đăng nhập") : t("Đăng ký")}</Text>}
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} style={{ minHeight: 48, justifyContent: 'center' }} onPress={() => setMode((value) => value === 'login' ? 'register' : 'login')}>
        <Text style={styles.link}>{mode === 'login' ? t("Chưa có tài khoản? Đăng ký") : t("Đã có tài khoản? Đăng nhập")}</Text>
      </Pressable>
    </ScrollView>
  );
}

function GroupAction(props: {
  title: string;
  placeholder: string;
  button: string;
  disabled: boolean;
  onSubmit: (value: string) => void;
}) {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [value, setValue] = useState('');
  return (
    <View style={styles.actionCard}>
      <Text style={styles.actionTitle}>{props.title}</Text>
      <View style={styles.actionRow}>
        <TextInput value={value} onChangeText={setValue} placeholder={props.placeholder} style={[styles.input, styles.flex]} />
        <Pressable
          style={[styles.smallButton, (!value.trim() || props.disabled) && styles.disabled]}
          disabled={!value.trim() || props.disabled}
          onPress={() => { props.onSubmit(value.trim()); setValue(''); }}
        >
          <Text style={styles.primaryText}>{props.button}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  container: { padding: 16, gap: 14, backgroundColor: colors.background },
  authContainer: { flexGrow: 1, justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.background },
  title: { color: colors.text, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  description: { color: colors.muted, lineHeight: 22, textAlign: 'center', marginBottom: 8 },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, color: colors.text, backgroundColor: colors.surface },
  primaryButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primary },
  primaryText: { color: colors.onPrimary, fontWeight: '800' },
  link: { color: colors.primary, fontWeight: '700', textAlign: 'center' },
  disabled: { opacity: 0.45 },
  accountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  account: { color: colors.text, fontSize: 17, fontWeight: '700' },
  caption: { color: colors.muted, fontSize: 13 },
  actionCard: { gap: 9, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  actionTitle: { color: colors.text, fontWeight: '800' },
  actionRow: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  smallButton: { minWidth: 78, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 12, backgroundColor: colors.primary },
  sectionTitle: { color: colors.text, fontSize: 19, fontWeight: '800', marginTop: 4 },
  empty: { color: colors.muted, textAlign: 'center', padding: 20 },
  groupCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  groupInfo: { flex: 1, gap: 4 },
  groupName: { color: colors.text, fontSize: 17, fontWeight: '800' },
  openFeed: { color: colors.primary, fontSize: 13, fontWeight: '700', marginTop: 2 },
  outlineButton: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, borderWidth: 1, borderColor: colors.primary },
  outlineText: { color: colors.primary, fontWeight: '800' },
  dangerCard: { gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.surface },
  dangerTitle: { color: colors.danger, fontSize: 17, fontWeight: '800' },
  dangerButton: { backgroundColor: colors.danger },
  cancelButton: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  cancelText: { color: colors.text, fontWeight: '800' },
  deleteAccountLink: { color: colors.danger, fontWeight: '700', textAlign: 'right' }
});
