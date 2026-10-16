import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { listGroups, type GroupSummary } from '@/api/groups';
import { listPhotos, updatePhoto, type PhotoRecord } from '@/db/photo.repository';
import { deleteLocalPhoto } from '@/features/library/photo-actions';
import { enqueueShare, processUploadQueue } from '@/queue/upload-queue';
import { colors } from '@/theme/colors';

export default function LibraryScreen() {
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>();
  const [refreshing, setRefreshing] = useState(false);
  const [detail, setDetail] = useState<PhotoRecord | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editNote, setEditNote] = useState('');
  const [shareTarget, setShareTarget] = useState<PhotoRecord | null>(null);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => setPhotos(await listPhotos()), []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const subjects = useMemo(
    () => [...new Set(photos.map((photo) => photo.subjectName))].sort((a, b) => a.localeCompare(b, 'vi')),
    [photos]
  );
  const sections = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('vi');
    const filtered = photos.filter((photo) => {
      const matchesSubject = !subjectFilter || photo.subjectName === subjectFilter;
      const haystack = `${photo.subjectName} ${photo.note ?? ''}`.toLocaleLowerCase('vi');
      return matchesSubject && (!normalized || haystack.includes(normalized));
    });
    const grouped = new Map<string, PhotoRecord[]>();
    for (const photo of filtered) {
      const items = grouped.get(photo.capturedLocalDate) ?? [];
      items.push(photo);
      grouped.set(photo.capturedLocalDate, items);
    }
    return [...grouped.entries()].map(([date, data]) => ({ date, data }));
  }, [photos, query, subjectFilter]);

  async function refresh(): Promise<void> {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  }

  function openDetail(photo: PhotoRecord): void {
    setDetail(photo);
    setEditSubject(photo.subjectName);
    setEditNote(photo.note ?? '');
  }

  async function saveDetail(): Promise<void> {
    if (!detail) return;
    setBusy(true);
    try {
      await updatePhoto({ id: detail.id, subjectName: editSubject, note: editNote });
      setDetail(null);
      await load();
    } catch (error) {
      Alert.alert('Không lưu được thay đổi', messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete(): void {
    if (!detail) return;
    Alert.alert('Xóa ảnh?', 'Ảnh gốc và toàn bộ lịch ôn cục bộ của ảnh sẽ bị xóa vĩnh viễn.', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Xóa', style: 'destructive', onPress: () => void removeDetail(detail) }
    ]);
  }

  async function removeDetail(photo: PhotoRecord): Promise<void> {
    setBusy(true);
    try {
      await deleteLocalPhoto(photo);
      setDetail(null);
      await load();
    } catch (error) {
      Alert.alert('Không xóa được ảnh', messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  async function openShare(photo: PhotoRecord): Promise<void> {
    try {
      const memberships = await listGroups();
      if (memberships.length === 0) {
        Alert.alert('Chưa có nhóm', 'Hãy tạo hoặc tham gia một nhóm trong tab Nhóm.');
        return;
      }
      setGroups(memberships);
      setShareTarget(photo);
    } catch (error) {
      Alert.alert('Cần đăng nhập', messageOf(error));
    }
  }

  async function shareTo(group: GroupSummary): Promise<void> {
    if (!shareTarget) return;
    setBusy(true);
    try {
      await enqueueShare(shareTarget.id, group.id);
      const result = await processUploadQueue();
      setShareTarget(null);
      if (result.blocked > 0) {
        Alert.alert('Không thể chia sẻ', 'Request bị Server từ chối và sẽ không tự động thử lại.');
        return;
      }
      Alert.alert(
        result.sent > 0 ? 'Đã chia sẻ' : 'Đã xếp hàng',
        result.sent > 0 ? `Ảnh đã được gửi vào ${group.name}.` : 'Ảnh sẽ tự gửi lại khi kết nối khả dụng.'
      );
    } catch (error) {
      Alert.alert('Không thể xếp hàng chia sẻ', messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        contentContainerStyle={sections.length === 0 ? styles.emptyContainer : styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
        ListHeaderComponent={
          <View style={styles.filters}>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Tìm theo môn học hoặc ghi chú"
              placeholderTextColor={colors.muted}
              style={styles.search}
              returnKeyType="search"
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subjects}>
              <FilterChip label="Tất cả" active={!subjectFilter} onPress={() => setSubjectFilter(undefined)} />
              {subjects.map((subject) => (
                <FilterChip key={subject} label={subject} active={subjectFilter === subject} onPress={() => setSubjectFilter(subject)} />
              ))}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{photos.length ? 'Không tìm thấy ảnh' : 'Chưa có ảnh bài giảng'}</Text>
            <Text style={styles.emptyBody}>{photos.length ? 'Thử từ khóa hoặc bộ lọc môn học khác.' : 'Mở tab Chụp để lưu nội dung đầu tiên. Ảnh gốc chỉ nằm trên thiết bị này.'}</Text>
          </View>
        }
        renderSectionHeader={({ section }) => <Text style={styles.sectionTitle}>{formatLocalDate(section.date)}</Text>}
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => openDetail(item)}>
            <Image source={{ uri: item.uri }} style={styles.thumbnail} resizeMode="cover" />
            <View style={styles.cardBody}>
              <Text style={styles.subject}>{item.subjectName}</Text>
              <Text numberOfLines={2} style={styles.note}>{item.note || 'Chưa có ghi chú'}</Text>
              <View style={styles.cardFooter}>
                <Text style={styles.date}>{new Date(item.capturedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</Text>
                {process.env.EXPO_PUBLIC_ENABLE_SOCIAL === 'true' ? (
                  <Pressable hitSlop={10} onPress={() => void openShare(item)}><Text style={styles.shareLink}>Chia sẻ</Text></Pressable>
                ) : null}
              </View>
            </View>
          </Pressable>
        )}
      />

      <Modal visible={detail !== null} animationType="slide" onRequestClose={() => !busy && setDetail(null)}>
        <View style={styles.detailScreen}>
          {detail ? <Image source={{ uri: detail.uri }} style={styles.detailImage} resizeMode="contain" /> : null}
          <View style={styles.detailForm}>
            <TextInput value={editSubject} onChangeText={setEditSubject} maxLength={100} placeholder="Môn học" style={styles.input} />
            <TextInput value={editNote} onChangeText={setEditNote} maxLength={500} placeholder="Ghi chú" multiline style={[styles.input, styles.noteInput]} />
            <View style={styles.detailActions}>
              <Pressable disabled={busy} onPress={confirmDelete}><Text style={styles.deleteText}>Xóa ảnh</Text></Pressable>
              <View style={styles.actionSpacer} />
              <Pressable disabled={busy} onPress={() => setDetail(null)}><Text style={styles.cancelText}>Đóng</Text></Pressable>
              <Pressable style={styles.saveButton} disabled={busy} onPress={() => void saveDetail()}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Lưu</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={shareTarget !== null} transparent animationType="slide" onRequestClose={() => !busy && setShareTarget(null)}>
        <Pressable style={styles.backdrop} onPress={() => !busy && setShareTarget(null)}>
          <View style={styles.sheet} onStartShouldSetResponder={() => true}>
            <Text style={styles.sheetTitle}>Chia sẻ vào nhóm</Text>
            <Text style={styles.sheetDescription}>Server chỉ nhận bản JPEG đã nén và loại bỏ metadata.</Text>
            {groups.map((group) => (
              <Pressable key={group.id} style={styles.groupOption} disabled={busy} onPress={() => void shareTo(group)}>
                <Text style={styles.groupName}>{group.name}</Text>
                <Text style={styles.groupMeta}>{group.memberCount} thành viên</Text>
              </Pressable>
            ))}
            {busy ? <ActivityIndicator color={colors.primary} /> : null}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function formatLocalDate(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Vui lòng thử lại.';
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 10, backgroundColor: colors.background },
  emptyContainer: { flexGrow: 1, padding: 16, backgroundColor: colors.background },
  filters: { gap: 10, marginBottom: 14 },
  search: { minHeight: 46, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.text, backgroundColor: colors.surface },
  subjects: { gap: 8, paddingRight: 8 },
  chip: { maxWidth: 180, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { color: colors.text, fontWeight: '600' },
  chipTextActive: { color: '#fff' },
  sectionTitle: { paddingVertical: 8, color: colors.muted, fontWeight: '800', textTransform: 'capitalize', backgroundColor: colors.background },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32, gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 21, fontWeight: '800' },
  emptyBody: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  card: { flexDirection: 'row', minHeight: 112, marginBottom: 10, overflow: 'hidden', borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  thumbnail: { width: 112, minHeight: 112, backgroundColor: colors.border },
  cardBody: { flex: 1, padding: 12, gap: 5 },
  subject: { color: colors.text, fontSize: 17, fontWeight: '700' },
  note: { color: colors.muted, fontSize: 14, lineHeight: 19 },
  cardFooter: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  date: { color: colors.muted, fontSize: 12 },
  shareLink: { color: colors.primary, fontWeight: '800' },
  detailScreen: { flex: 1, backgroundColor: '#101510' },
  detailImage: { flex: 1, width: '100%' },
  detailForm: { gap: 10, padding: 16, paddingBottom: 28, backgroundColor: colors.surface },
  input: { minHeight: 46, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.text },
  noteInput: { minHeight: 76, textAlignVertical: 'top' },
  detailActions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  actionSpacer: { flex: 1 },
  deleteText: { color: colors.danger, fontWeight: '800' },
  cancelText: { color: colors.muted, fontWeight: '700' },
  saveButton: { minWidth: 82, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.primary },
  saveText: { color: '#fff', fontWeight: '800' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheet: { gap: 10, padding: 20, paddingBottom: 32, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: colors.surface },
  sheetTitle: { color: colors.text, fontSize: 21, fontWeight: '800' },
  sheetDescription: { color: colors.muted, lineHeight: 20 },
  groupOption: { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  groupName: { color: colors.text, fontSize: 16, fontWeight: '800' },
  groupMeta: { color: colors.muted, fontSize: 13, marginTop: 3 }
});
