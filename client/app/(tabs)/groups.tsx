import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { useRouter } from 'expo-router';
import { deleteAccount, login, logout, register } from '@/api/auth';
import {
  createGroup,
  createInvite,
  joinGroup,
  listGroups,
  type GroupSummary
} from '@/api/groups';
import { getSession, type Session } from '@/auth/session';
import { colors } from '@/theme/colors';
import { clearAllServerSyncState } from '@/queue/delete-queue';

export default function GroupsScreen() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  const loadGroups = useCallback(async () => {
    setGroups(await listGroups());
  }, []);

  useEffect(() => {
    getSession().then((value) => {
      setSession(value);
      if (value) void loadGroups();
    });
  }, [loadGroups]);

  if (session === undefined) {
    return <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>;
  }
  if (!session) {
    return <AuthForm onAuthenticated={(value) => { setSession(value); void loadGroups(); }} />;
  }

  async function run(action: () => Promise<unknown>): Promise<void> {
    setBusy(true);
    try {
      await action();
      await loadGroups();
    } catch (error) {
      Alert.alert('Chưa thực hiện được', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }

  async function removeAccount(): Promise<void> {
    setBusy(true);
    try {
      await deleteAccount(deletePassword);
      await clearAllServerSyncState().catch(() => undefined);
      setSession(null);
      setGroups([]);
      setDeletePassword('');
      setDeletingAccount(false);
    } catch (error) {
      Alert.alert('Không xóa được tài khoản', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.accountRow}>
        <View>
          <Text style={styles.caption}>Đang đăng nhập</Text>
          <Text style={styles.account}>{session.user.displayName || session.user.email}</Text>
        </View>
        <Pressable onPress={() => run(async () => { await logout(); setSession(null); setGroups([]); })}>
          <Text style={styles.link}>Đăng xuất</Text>
        </Pressable>
      </View>
      {deletingAccount ? (
        <View style={styles.dangerCard}>
          <Text style={styles.dangerTitle}>Xóa tài khoản server</Text>
          <Text style={styles.caption}>Nhập mật khẩu để xóa tài khoản, nhóm sở hữu và mọi ảnh đã chia sẻ. Dữ liệu học tập local vẫn được giữ.</Text>
          <TextInput
            value={deletePassword}
            onChangeText={setDeletePassword}
            placeholder="Mật khẩu xác nhận"
            secureTextEntry
            style={styles.input}
          />
          <View style={styles.actionRow}>
            <Pressable style={[styles.smallButton, styles.cancelButton]} disabled={busy} onPress={() => { setDeletingAccount(false); setDeletePassword(''); }}>
              <Text style={styles.cancelText}>Hủy</Text>
            </Pressable>
            <Pressable
              style={[styles.smallButton, styles.dangerButton, (!deletePassword || busy) && styles.disabled]}
              disabled={!deletePassword || busy}
              onPress={() => void removeAccount()}
            >
              <Text style={styles.primaryText}>Xóa vĩnh viễn</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable disabled={busy} onPress={() => setDeletingAccount(true)}>
          <Text style={styles.deleteAccountLink}>Xóa tài khoản server</Text>
        </Pressable>
      )}

      <GroupAction
        title="Tạo nhóm"
        placeholder="Tên nhóm học"
        button="Tạo"
        disabled={busy}
        onSubmit={(value) => run(() => createGroup(value))}
      />
      <GroupAction
        title="Vào nhóm"
        placeholder="Mã mời"
        button="Tham gia"
        disabled={busy}
        onSubmit={(value) => run(() => joinGroup(value))}
      />

      <Text style={styles.sectionTitle}>Nhóm của bạn</Text>
      {groups.length === 0 ? <Text style={styles.empty}>Bạn chưa tham gia nhóm nào.</Text> : null}
      {groups.map((group) => (
        <View key={group.id} style={styles.groupCard}>
          <Pressable
            style={styles.groupInfo}
            accessibilityRole="button"
            accessibilityLabel={`Mở bảng tin nhóm ${group.name}`}
            onPress={() => router.push({
              pathname: '/groups/[groupId]',
              params: { groupId: group.id, name: group.name, role: group.role }
            })}
          >
            <Text style={styles.groupName}>{group.name}</Text>
            <Text style={styles.caption}>{group.memberCount} thành viên · {group.role}</Text>
            <Text style={styles.openFeed}>Mở bảng tin →</Text>
          </Pressable>
          {group.role === 'OWNER' ? (
            <Pressable
              style={styles.outlineButton}
              disabled={busy}
              onPress={() => run(async () => {
                const invite = await createInvite(group.id);
                Alert.alert('Mã mời', `${invite.code}\nHết hạn: ${new Date(invite.expiresAt).toLocaleString('vi-VN')}`);
              })}
            >
              <Text style={styles.outlineText}>Mời</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

function AuthForm({ onAuthenticated }: { onAuthenticated: (session: Session) => void }) {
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
      Alert.alert('Không thể đăng nhập', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.authContainer}>
      <Text style={styles.title}>{mode === 'login' ? 'Đăng nhập để dùng nhóm' : 'Tạo tài khoản'}</Text>
      <Text style={styles.description}>Camera, thư viện và ôn tập vẫn hoạt động khi chưa đăng nhập.</Text>
      {mode === 'register' ? (
        <TextInput value={displayName} onChangeText={setDisplayName} placeholder="Tên hiển thị" style={styles.input} />
      ) : null}
      <TextInput
        value={email}
        onChangeText={setEmail}
        placeholder="Email"
        keyboardType="email-address"
        autoCapitalize="none"
        style={styles.input}
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder="Mật khẩu tối thiểu 8 ký tự"
        secureTextEntry
        style={styles.input}
      />
      <Pressable style={[styles.primaryButton, busy && styles.disabled]} onPress={submit} disabled={busy}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{mode === 'login' ? 'Đăng nhập' : 'Đăng ký'}</Text>}
      </Pressable>
      <Pressable onPress={() => setMode((value) => value === 'login' ? 'register' : 'login')}>
        <Text style={styles.link}>{mode === 'login' ? 'Chưa có tài khoản? Đăng ký' : 'Đã có tài khoản? Đăng nhập'}</Text>
      </Pressable>
    </View>
  );
}

function GroupAction(props: {
  title: string;
  placeholder: string;
  button: string;
  disabled: boolean;
  onSubmit: (value: string) => void;
}) {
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

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  container: { padding: 16, gap: 14, backgroundColor: colors.background },
  authContainer: { flex: 1, justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.background },
  title: { color: colors.text, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  description: { color: colors.muted, lineHeight: 22, textAlign: 'center', marginBottom: 8 },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, color: colors.text, backgroundColor: colors.surface },
  primaryButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primary },
  primaryText: { color: '#fff', fontWeight: '800' },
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
