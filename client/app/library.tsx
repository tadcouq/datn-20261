import { PhotoFormLayout } from '@/components/PhotoFormLayout';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DataState } from '@/components/DataState';
import { useLocalResource } from '@/components/useLocalResource';
import { Alert } from '@/platform/alert';
import { t, getLocale } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useMemo, useState } from 'react';
import { Stack } from 'expo-router';
import { SettingsBackButton } from '@/components/SettingsBackButton';
import {
  ActivityIndicator,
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
import { listGroups, type GroupSummary } from '@/api/groups';
import { listPhotos, updatePhoto, type PhotoRecord } from '@/db/photo.repository';
import { deleteLocalPhoto } from '@/features/library/photo-actions';
import { enqueueShare, processUploadQueue } from '@/queue/upload-queue';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

export default function LibraryScreen() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { data: photos, loading, error, reload: load } = useLocalResource<PhotoRecord[]>(listPhotos, []);
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>();
  const [refreshing, setRefreshing] = useState(false);
  const [detail, setDetail] = useState<PhotoRecord | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editNote, setEditNote] = useState('');
  const [shareTarget, setShareTarget] = useState<PhotoRecord | null>(null);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [busy, setBusy] = useState(false);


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
      Alert.alert(t("Không lưu được thay đổi"), messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete(): void {
    if (!detail) return;
    Alert.alert(t("Xóa ảnh?"), t("Ảnh gốc và toàn bộ lịch ôn cục bộ của ảnh sẽ bị xóa vĩnh viễn."), [
      { text: t("Hủy"), style: 'cancel' },
      { text: t("Xóa"), style: 'destructive', onPress: () => void removeDetail(detail) }
    ]);
  }

  async function removeDetail(photo: PhotoRecord): Promise<void> {
    setBusy(true);
    try {
      await deleteLocalPhoto(photo);
      setDetail(null);
      await load();
    } catch (error) {
      Alert.alert(t("Không xóa được ảnh"), messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  async function openShare(photo: PhotoRecord): Promise<void> {
    if (busy) return;
    setBusy(true);
    try {
      const memberships = await listGroups();
      if (memberships.length === 0) {
        Alert.alert(t("Chưa có nhóm"), t("Hãy tạo hoặc tham gia một nhóm trong tab Nhóm."));
        return;
      }
      setGroups(memberships);
      setShareTarget(photo);
    } catch (error) {
      Alert.alert(t("Không thể chia sẻ"), messageOf(error));
    } finally {
      setBusy(false);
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
        Alert.alert(t("Không thể chia sẻ"), t("Request bị Server từ chối và sẽ không tự động thử lại."));
        return;
      }
      Alert.alert(
        result.sent > 0 ? t("Đã chia sẻ") : t("Đã xếp hàng"),
        result.sent > 0 ? t("Ảnh đã được gửi vào {0}.", { 0: group.name }) : t("Ảnh sẽ tự gửi lại khi kết nối khả dụng.")
      );
    } catch (error) {
      Alert.alert(t("Không thể xếp hàng chia sẻ"), messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  const header = <Stack.Screen options={{ headerShown: true, title: t("Thư viện ảnh cũ"), headerBackVisible: false, headerLeft: () => <SettingsBackButton fallback="/settings" /> }} />;

  if (loading || error) return <>{header}<DataState loading={loading} message={t("Không đọc được thư viện cục bộ.")} onRetry={() => void load()} /></>;

  return (
    <>
      {header}
      <SectionList
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        sections={sections}
        keyExtractor={(item) => item.id}
        contentContainerStyle={sections.length === 0 ? styles.emptyContainer : styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
        ListHeaderComponent={
          <View style={styles.filters}>
            <TextInput
              accessibilityLabel={t("Tìm theo môn học hoặc ghi chú")}
              value={query}
              onChangeText={setQuery}
              placeholder={t("Tìm theo môn học hoặc ghi chú")}
              placeholderTextColor={colors.muted}
              style={styles.search}
              returnKeyType="search"
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subjects}>
              <FilterChip label={t("Tất cả")} active={!subjectFilter} onPress={() => setSubjectFilter(undefined)} />
              {subjects.map((subject) => (
                <FilterChip key={subject} label={subject} active={subjectFilter === subject} onPress={() => setSubjectFilter(subject)} />
              ))}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{photos.length ? t("Không tìm thấy ảnh") : t("Chưa có ảnh bài giảng")}</Text>
            <Text style={styles.emptyBody}>{photos.length ? t("Thử từ khóa hoặc bộ lọc môn học khác.") : t("Mở tab Chụp để lưu nội dung đầu tiên. Ảnh gốc chỉ nằm trên thiết bị này.")}</Text>
          </View>
        }
        renderSectionHeader={({ section }) => <Text style={styles.sectionTitle}>{formatLocalDate(section.date)}</Text>}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" style={styles.card} onPress={() => openDetail(item)}>
            <Image source={{ uri: item.uri }} style={styles.thumbnail} resizeMode="cover" />
            <View style={styles.cardBody}>
              <Text style={styles.subject}>{item.subjectName}</Text>
              <Text numberOfLines={2} style={styles.note}>{item.note || t("Chưa có ghi chú")}</Text>
              <View style={styles.cardFooter}>
                <Text style={styles.date}>{new Date(item.capturedAt).toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' })}</Text>
                {process.env.EXPO_PUBLIC_ENABLE_SOCIAL === 'true' ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={t("Chia sẻ")} style={styles.textButton} disabled={busy} onPress={(event) => { event.stopPropagation(); void openShare(item); }}><Text style={styles.shareLink}>{t("Chia sẻ")}</Text></Pressable>
                ) : null}
              </View>
            </View>
          </Pressable>
        )}
      />

      <Modal visible={detail !== null} animationType="slide" onRequestClose={() => !busy && setDetail(null)}>
        <PhotoFormLayout modal uri={detail?.uri}>
          <View style={styles.detailForm}>
            <TextInput accessibilityLabel={t("Môn học")} editable={!busy} placeholderTextColor={colors.muted} value={editSubject} onChangeText={setEditSubject} maxLength={100} placeholder={t("Môn học")} style={styles.input} />
            <TextInput accessibilityLabel={t("Ghi chú")} editable={!busy} placeholderTextColor={colors.muted} value={editNote} onChangeText={setEditNote} maxLength={500} placeholder={t("Ghi chú")} multiline style={[styles.input, styles.noteInput]} />
            <View style={styles.detailActions}>
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} style={styles.textButton} disabled={busy} onPress={confirmDelete}><Text style={styles.deleteText}>{t("Xóa ảnh")}</Text></Pressable>
              <View style={styles.actionSpacer} />
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} style={styles.textButton} disabled={busy} onPress={() => setDetail(null)}><Text style={styles.cancelText}>{t("Đóng")}</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={t("Lưu")} accessibilityState={{ disabled: busy, busy }} style={styles.saveButton} disabled={busy} onPress={() => void saveDetail()}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>{t("Lưu")}</Text>}
              </Pressable>
            </View>
          </View>
        </PhotoFormLayout>
      </Modal>

      <Modal visible={shareTarget !== null} transparent animationType="slide" onRequestClose={() => !busy && setShareTarget(null)}>
        <View style={styles.backdrop}>
          <Pressable accessible={false} style={StyleSheet.absoluteFill} disabled={busy} onPress={() => setShareTarget(null)} />
          <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheetContainer}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheet}>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} style={styles.textButton} onPress={() => setShareTarget(null)}>
              <Text style={styles.cancelText}>{t("Đóng")}</Text>
            </Pressable>
            <Text style={styles.sheetTitle}>{t("Chia sẻ vào nhóm")}</Text>
            <Text style={styles.sheetDescription}>{t("Server chỉ nhận bản JPEG đã nén và loại bỏ metadata.")}</Text>
            {groups.map((group) => (
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} key={group.id} style={styles.groupOption} disabled={busy} onPress={() => void shareTo(group)}>
                <Text style={styles.groupName}>{group.name}</Text>
                <Text style={styles.groupMeta}>{t("{0} thành viên", { 0: group.memberCount })}</Text>
              </Pressable>
            ))}
            {busy ? <ActivityIndicator color={colors.primary} /> : null}
          </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function formatLocalDate(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString(getLocale(), { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
}

function messageOf(error: unknown): string {
  return error instanceof Error ? t(error.message) : t("Vui lòng thử lại.");
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  list: { padding: 16, gap: 10, backgroundColor: colors.background },
  emptyContainer: { flexGrow: 1, padding: 16, backgroundColor: colors.background },
  filters: { gap: 10, marginBottom: 14 },
  search: { minHeight: 46, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.text, backgroundColor: colors.surface },
  subjects: { gap: 8, paddingRight: 8 },
  chip: { minHeight: 48, justifyContent: 'center', maxWidth: 180, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { color: colors.text, fontWeight: '600' },
  chipTextActive: { color: colors.onPrimary },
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
  detailForm: { gap: 10, padding: 16, paddingBottom: 28, backgroundColor: colors.surface },
  input: { minHeight: 46, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.text },
  noteInput: { minHeight: 76, textAlignVertical: 'top' },
  detailActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 },
  actionSpacer: { flex: 1 },
  deleteText: { color: colors.danger, fontWeight: '800' },
  cancelText: { color: colors.muted, fontWeight: '700' },
  saveButton: { minWidth: 82, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.primary },
  saveText: { color: colors.onPrimary, fontWeight: '800' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  textButton: { minHeight: 48, minWidth: 48, paddingHorizontal: 8, justifyContent: 'center', alignItems: 'center' },
  sheetContainer: { maxHeight: '80%', borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: colors.surface, overflow: 'hidden' },
  sheet: { gap: 10, padding: 20, paddingBottom: 32, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: colors.surface },
  sheetTitle: { color: colors.text, fontSize: 21, fontWeight: '800' },
  sheetDescription: { color: colors.muted, lineHeight: 20 },
  groupOption: { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  groupName: { color: colors.text, fontSize: 16, fontWeight: '800' },
  groupMeta: { color: colors.muted, fontSize: 13, marginTop: 3 }
});
