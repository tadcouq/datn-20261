import { Alert } from '@/platform/alert';
import { t, getLocale } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { deleteShare, getMediaUrl, listShares, reportShare, type ShareSummary } from '@/api/shares';
import { getSession } from '@/auth/session';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import {
  deleteGroup,
  leaveGroup,
  listMembers,
  removeGroupMember,
  revokeInvites,
  type GroupMemberSummary
} from '@/api/groups';
import { clearGroupSyncState } from '@/queue/delete-queue';

const DEFAULT_REPORT_REASON = 'Nội dung không phù hợp';

export default function GroupFeedScreen() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ groupId: string; name?: string; role?: string }>();
  const groupId = Array.isArray(params.groupId) ? params.groupId[0] : params.groupId;
  const groupName = valueOf(params.name) || t("Nhóm học");
  const isOwner = valueOf(params.role) === 'OWNER';
  const [currentUserId, setCurrentUserId] = useState<string>();
  const [shares, setShares] = useState<ShareSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionShareId, setActionShareId] = useState<string>();
  const [fullImageUrl, setFullImageUrl] = useState<string>();
  const [members, setMembers] = useState<GroupMemberSummary[]>([]);
  const [managementBusy, setManagementBusy] = useState(false);

  const load = useCallback(async (refresh = false) => {
    if (!groupId) return;
    refresh ? setRefreshing(true) : setLoading(true);
    try {
      const [nextShares, nextMembers] = await Promise.all([
        listShares(groupId),
        isOwner ? listMembers(groupId) : Promise.resolve([])
      ]);
      setShares(nextShares);
      setMembers(nextMembers);
    } catch (error) {
      Alert.alert(t("Không tải được bảng tin"), messageOf(error));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [groupId, isOwner]);

  useEffect(() => {
    getSession().then((session) => setCurrentUserId(session?.user.id));
    void load();
  }, [load]);

  async function openShare(share: ShareSummary): Promise<void> {
    if (!groupId) return;
    setActionShareId(share.id);
    try {
      const media = await getMediaUrl(groupId, share.id);
      setFullImageUrl(media.url);
    } catch (error) {
      Alert.alert(t("Không mở được ảnh"), messageOf(error));
    } finally {
      setActionShareId(undefined);
    }
  }

  function confirmDelete(share: ShareSummary): void {
    Alert.alert(t("Gỡ ảnh khỏi nhóm?"), t("Ảnh chia sẻ sẽ không còn xuất hiện với các thành viên."), [
      { text: t("Hủy"), style: 'cancel' },
      {
        text: t("Gỡ ảnh"),
        style: 'destructive',
        onPress: () => void removeShare(share)
      }
    ]);
  }

  async function removeShare(share: ShareSummary): Promise<void> {
    if (!groupId) return;
    setActionShareId(share.id);
    try {
      await deleteShare(groupId, share.id);
      setShares((current) => current.filter((item) => item.id !== share.id));
    } catch (error) {
      Alert.alert(t("Không gỡ được ảnh"), messageOf(error));
    } finally {
      setActionShareId(undefined);
    }
  }

  function confirmReport(share: ShareSummary): void {
    Alert.alert(t("Báo cáo nội dung?"), t(DEFAULT_REPORT_REASON), [
      { text: t("Hủy"), style: 'cancel' },
      { text: t("Báo cáo"), onPress: () => void submitReport(share) }
    ]);
  }

  async function submitReport(share: ShareSummary): Promise<void> {
    if (!groupId) return;
    setActionShareId(share.id);
    try {
      await reportShare(groupId, share.id, DEFAULT_REPORT_REASON);
      Alert.alert(t("Đã gửi báo cáo"), t("Quản trị viên nhóm có thể xem xét nội dung này."));
    } catch (error) {
      Alert.alert(t("Không gửi được báo cáo"), messageOf(error));
    } finally {
      setActionShareId(undefined);
    }
  }

  function confirmLeave(): void {
    Alert.alert(t("Rời nhóm?"), t("Mọi ảnh bạn đã chia sẻ trong nhóm sẽ bị gỡ. Ảnh gốc trên máy vẫn được giữ."), [
      { text: t("Hủy"), style: 'cancel' },
      { text: t("Rời nhóm"), style: 'destructive', onPress: () => void leaveCurrentGroup() }
    ]);
  }

  async function leaveCurrentGroup(): Promise<void> {
    setManagementBusy(true);
    try {
      await leaveGroup(groupId);
      await clearGroupSyncState(groupId);
      router.back();
    } catch (error) {
      Alert.alert(t("Không rời được nhóm"), messageOf(error));
    } finally {
      setManagementBusy(false);
    }
  }

  function confirmRemoveMember(member: GroupMemberSummary): void {
    Alert.alert(t("Xóa thành viên?"), t("{0} và các ảnh họ đã chia sẻ sẽ bị gỡ khỏi nhóm.", { 0: member.displayName || member.email }), [
      { text: t("Hủy"), style: 'cancel' },
      { text: t("Xóa"), style: 'destructive', onPress: () => void removeMember(member) }
    ]);
  }

  async function removeMember(member: GroupMemberSummary): Promise<void> {
    setManagementBusy(true);
    try {
      await removeGroupMember(groupId, member.id);
      setMembers((current) => current.filter((item) => item.id !== member.id));
      setShares((current) => current.filter((share) => share.ownerId !== member.id));
    } catch (error) {
      Alert.alert(t("Không xóa được thành viên"), messageOf(error));
    } finally {
      setManagementBusy(false);
    }
  }

  function confirmDeleteGroup(): void {
    Alert.alert(t("Giải tán nhóm?"), t("Mã mời, membership và toàn bộ ảnh chia sẻ của nhóm sẽ bị xóa vĩnh viễn."), [
      { text: t("Hủy"), style: 'cancel' },
      { text: t("Giải tán"), style: 'destructive', onPress: () => void deleteCurrentGroup() }
    ]);
  }

  async function deleteCurrentGroup(): Promise<void> {
    setManagementBusy(true);
    try {
      await deleteGroup(groupId);
      await clearGroupSyncState(groupId);
      router.back();
    } catch (error) {
      Alert.alert(t("Không giải tán được nhóm"), messageOf(error));
    } finally {
      setManagementBusy(false);
    }
  }

  async function revokeCurrentInvites(): Promise<void> {
    setManagementBusy(true);
    try {
      const result = await revokeInvites(groupId);
      Alert.alert(t("Đã thu hồi"), t("{0} mã mời còn hiệu lực đã bị thu hồi.", { 0: result.revoked }));
    } catch (error) {
      Alert.alert(t("Không thu hồi được mã mời"), messageOf(error));
    } finally {
      setManagementBusy(false);
    }
  }

  if (!groupId) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.empty}>{t("Thiếu mã nhóm.")}</Text>
        <Pressable onPress={() => router.back()}><Text style={styles.link}>{t("Quay lại")}</Text></Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ headerShown: true, title: groupName }} />
      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : (
        <FlatList
          data={shares}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.primary} />}
          ListEmptyComponent={<Text style={styles.empty}>{t("Nhóm chưa có ảnh chia sẻ.")}</Text>}
          ListHeaderComponent={
            <View style={styles.managementCard}>
              <Text style={styles.managementTitle}>{t("Quản lý nhóm")}</Text>
              {isOwner ? (
                <>
                  {members.map((member) => (
                    <View key={member.id} style={styles.memberRow}>
                      <View style={styles.meta}>
                        <Text style={styles.memberName}>{member.displayName || member.email}</Text>
                        <Text style={styles.size}>{member.role} · {member.email}</Text>
                      </View>
                      {member.role === 'MEMBER' ? (
                        <Pressable disabled={managementBusy} onPress={() => confirmRemoveMember(member)}>
                          <Text style={styles.delete}>{t("Xóa")}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ))}
                  <View style={styles.managementActions}>
                    <Pressable disabled={managementBusy} style={styles.outlineAction} onPress={() => void revokeCurrentInvites()}>
                      <Text style={styles.link}>{t("Thu hồi mã mời")}</Text>
                    </Pressable>
                    <Pressable disabled={managementBusy} style={styles.dangerAction} onPress={confirmDeleteGroup}>
                      <Text style={styles.delete}>{t("Giải tán nhóm")}</Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <Pressable disabled={managementBusy} style={styles.dangerAction} onPress={confirmLeave}>
                  <Text style={styles.delete}>{t("Rời nhóm")}</Text>
                </Pressable>
              )}
            </View>
          }
          renderItem={({ item }) => {
            const canDelete = isOwner || item.ownerId === currentUserId;
            const busy = actionShareId === item.id;
            return (
              <View style={styles.card}>
                <Pressable disabled={busy} onPress={() => void openShare(item)}>
                  <Image source={{ uri: item.thumbnailUrl }} style={styles.thumbnail} resizeMode="cover" />
                  {busy ? <View style={styles.imageBusy}><ActivityIndicator color="#fff" /></View> : null}
                </Pressable>
                <View style={styles.cardFooter}>
                  <View style={styles.meta}>
                    <Text style={styles.date}>{new Date(item.createdAt).toLocaleString(getLocale())}</Text>
                    <Text style={styles.size}>{t("{0} × {1}", { 0: item.width, 1: item.height })}</Text>
                  </View>
                  <Pressable disabled={busy} onPress={() => confirmReport(item)}>
                    <Text style={styles.report}>{t("Báo cáo")}</Text>
                  </Pressable>
                  {canDelete ? (
                    <Pressable disabled={busy} onPress={() => confirmDelete(item)}>
                      <Text style={styles.delete}>{t("Gỡ")}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          }}
        />
      )}

      <Modal visible={Boolean(fullImageUrl)} transparent animationType="fade" onRequestClose={() => setFullImageUrl(undefined)}>
        <View style={styles.modal}>
          <Pressable style={styles.closeButton} onPress={() => setFullImageUrl(undefined)}>
            <Text style={styles.closeText}>{t("Đóng")}</Text>
          </Pressable>
          {fullImageUrl ? <Image source={{ uri: fullImageUrl }} style={styles.fullImage} resizeMode="contain" /> : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function valueOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? t(error.message) : t("Vui lòng thử lại.");
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.background },
  list: { padding: 14, gap: 14 },
  emptyList: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  empty: { color: colors.muted, fontSize: 16, textAlign: 'center' },
  link: { color: colors.primary, fontWeight: '800' },
  card: { overflow: 'hidden', borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  thumbnail: { width: '100%', aspectRatio: 4 / 3, backgroundColor: colors.border },
  imageBusy: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.overlay },
  cardFooter: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 12 },
  meta: { flex: 1, gap: 3 },
  date: { color: colors.text, fontWeight: '700' },
  size: { color: colors.muted, fontSize: 12 },
  report: { color: colors.primary, fontWeight: '700' },
  delete: { color: colors.danger, fontWeight: '800' },
  modal: { flex: 1, justifyContent: 'center', backgroundColor: '#000' },
  fullImage: { width: '100%', height: '100%' },
  closeButton: { position: 'absolute', zIndex: 1, top: 48, right: 18, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, backgroundColor: colors.overlay },
  closeText: { color: '#fff', fontWeight: '800' },
  managementCard: { gap: 10, padding: 14, marginBottom: 4, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  managementTitle: { color: colors.text, fontSize: 17, fontWeight: '900' },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
  memberName: { color: colors.text, fontWeight: '800' },
  managementActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  outlineAction: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: colors.primary },
  dangerAction: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: colors.danger }
});
