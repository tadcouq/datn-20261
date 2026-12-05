import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { getCapture, type CaptureDetail } from '@/api/captures';
import { ApiError } from '@/api/http';
import { DataState } from '@/components/DataState';
import { PhotoFormLayout } from '@/components/PhotoFormLayout';
import { useLocalResource } from '@/components/useLocalResource';
import { getCachedCourse } from '@/db/course.repository';
import { splitCaptureChoices, type MatchCandidate } from '@/domain/capture-match';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { processDeviceCardGenerations } from '@/queue/device-card-generation';
import {
  confirmLocalCapture,
  getLocalCapture,
  processCaptureQueue,
  recordServerCapture,
  retryCaptureSync,
  type LocalCapture
} from '@/queue/capture-queue';
import { useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

interface ScreenData {
  capture: LocalCapture | null;
  detail: CaptureDetail | null;
  offline: boolean;
  /** PHOTO_NOTES captures have no slide to pick: the screen only shows the photo, its text and sync state. */
  notesOnly: boolean;
}

export default function ConfirmCaptureScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ captureId: string }>();
  const captureId = Array.isArray(params.captureId) ? params.captureId[0] : params.captureId;
  // undefined: nothing chosen yet; null: "Không thuộc slide".
  const [selected, setSelected] = useState<string | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  const read = useCallback(async (): Promise<ScreenData> => {
    const capture = captureId ? await getLocalCapture(captureId) : null;
    const course = capture ? await getCachedCourse(capture.courseId).catch(() => null) : null;
    const notesOnly = course?.mode === 'PHOTO_NOTES';
    if (!capture?.serverCaptureId) return { capture, detail: null, offline: false, notesOnly };
    try {
      const detail = await getCapture(capture.serverCaptureId);
      await recordServerCapture(capture.id, detail);
      return { capture: await getLocalCapture(capture.id), detail, offline: false, notesOnly };
    } catch {
      return { capture, detail: null, offline: true, notesOnly };
    }
  }, [captureId]);
  const { data, loading, error, reload } = useLocalResource<ScreenData>(read, { capture: null, detail: null, offline: false, notesOnly: false });

  if (loading && !data.capture) return <DataState loading message="" onRetry={() => void reload()} />;
  if (error || !data.capture) return <DataState loading={false} message={t('Không tìm thấy ảnh chụp.')} onRetry={() => void reload()} />;
  const capture = data.capture;
  // Offline or before the first refresh, fall back to the suggestions cached at sync time.
  const choices = splitCaptureChoices(data.detail?.match.candidates ?? capture.candidates);

  async function syncNow(): Promise<void> {
    await retryCaptureSync(capture.id);
    await processCaptureQueue().catch(() => undefined);
    await reload();
  }

  async function confirm(): Promise<void> {
    if (selected === undefined || saving) return;
    setSaving(true);
    try {
      const outcome = await confirmLocalCapture(capture, selected);
      if (outcome === 'queued') {
        Alert.alert(t('Đã lưu lựa chọn'), t('Lựa chọn sẽ được gửi lên máy chủ khi có kết nối.'));
      } else {
        // With Apple Intelligence the server waits for this iPhone to write the drafts.
        void processDeviceCardGenerations().catch(() => undefined);
      }
      router.back();
    } catch (cause) {
      const message = cause instanceof ApiError && cause.code === 'CAPTURE_HAS_ACCEPTED_CARDS'
        ? t('Ảnh chụp đã có thẻ được duyệt nên không đổi slide được.')
        : cause instanceof Error ? cause.message : t('Vui lòng thử lại.');
      Alert.alert(t('Chưa xác nhận được'), message);
    } finally {
      setSaving(false);
    }
  }

  const renderCandidate = (candidate: MatchCandidate, primary: boolean) => <Pressable
    key={candidate.id}
    accessibilityRole="radio"
    accessibilityState={{ checked: selected === candidate.id }}
    onPress={() => setSelected(candidate.id)}
    style={[styles.candidate, primary && styles.primaryCandidate, selected === candidate.id && styles.selected]}
  >
    <Image source={{ uri: candidate.thumbnailUrl }} style={primary ? styles.primaryThumb : styles.thumb} resizeMode="cover" />
    <View style={styles.flex}>
      <Text style={styles.candidateTitle}>{t('Slide {index}', { index: candidate.index })} · {candidate.deckFileName}{candidate.deckKind === 'EXERCISE' ? ` · ${t('Bài tập')}` : ''}</Text>
      {candidate.outsideWeek ? <Text style={styles.caption}>{t('Ở {week}', { week: candidate.weekTitle ?? '' })}</Text> : null}
      {candidate.excerpt ? <Text numberOfLines={primary ? 4 : 2} style={styles.caption}>{candidate.excerpt}</Text> : null}
      {candidate.id === capture.slideId ? <Text style={styles.badge}>{t('Đang gắn')}</Text> : null}
    </View>
  </Pressable>;

  return <>
    <Stack.Screen options={{ headerShown: true, title: data.notesOnly ? t('Ảnh chụp ghi chú') : t('Xác nhận slide') }} />
    <PhotoFormLayout uri={capture.uri}>
      <View style={styles.container}>
        {capture.ocrText
          ? <Text numberOfLines={data.notesOnly ? undefined : 4} style={styles.ocr}>{capture.ocrText}</Text>
          : <Text style={styles.hint}>{t('Không nhận dạng được chữ trong ảnh.')}</Text>}

        {!capture.serverCaptureId ? <View style={styles.notice}>
          <Text style={styles.noticeText}>{syncLabel(capture)}{capture.lastError ? ` · ${capture.lastError}` : ''}</Text>
          <Pressable accessibilityRole="button" style={styles.outlineButton} onPress={() => void syncNow()}>
            <Text style={styles.outlineText}>{t('Đồng bộ ngay')}</Text>
          </Pressable>
        </View> : null}

        {data.offline && !data.notesOnly ? <View style={styles.notice}>
          <Text style={styles.noticeText}>{t('Không tải được gợi ý slide. Kiểm tra kết nối và thử lại.')}</Text>
          <Pressable accessibilityRole="button" style={styles.outlineButton} onPress={() => void reload()}>
            <Text style={styles.outlineText}>{t('Thử lại')}</Text>
          </Pressable>
        </View> : null}

        {capture.confirmPending ? <Text style={styles.hint}>{t('Lựa chọn đang chờ đồng bộ lên máy chủ.')}</Text> : null}

        {data.notesOnly ? <>
          <Text style={styles.hint}>{capture.ocrText
            ? t('Thẻ AI được tạo từ chữ trong ảnh sau khi ảnh được đồng bộ. Duyệt thẻ ở tab Thẻ ôn.')
            : t('Ảnh không có chữ nên không tạo được thẻ. Ảnh vẫn được lưu trong môn học.')}</Text>
          {capture.ocrText && capture.serverCaptureId ? <Pressable accessibilityRole="button" style={styles.outlineButton} onPress={() => router.push('/(tabs)/cards')}>
            <Text style={styles.outlineText}>{t('Mở tab Thẻ ôn')}</Text>
          </Pressable> : null}
        </> : null}

        {!loading && !data.notesOnly ? <>
          {capture.matchStatus === 'CONFIRMED' || capture.matchStatus === 'NONE'
            ? <Text style={styles.hint}>{capture.matchStatus === 'NONE' ? t('Đã đánh dấu: không thuộc slide nào.') : t('Đã xác nhận slide. Bạn vẫn có thể đổi lựa chọn.')}</Text>
            : null}
          {choices.primary ? <>
            <Text style={styles.sectionTitle}>{t('Gợi ý phù hợp nhất')}</Text>
            {renderCandidate(choices.primary, true)}
          </> : <Text style={styles.hint}>{capture.serverCaptureId
            ? t('Chưa có slide nào trong tuần để so khớp. Khi tài liệu xử lý xong, gợi ý sẽ xuất hiện ở đây.')
            : t('Gợi ý slide sẽ có sau khi ảnh được đồng bộ. Bạn vẫn có thể đánh dấu ảnh không thuộc slide.')}</Text>}
          {choices.alternatives.length ? <Text style={styles.sectionTitle}>{t('Lựa chọn khác')}</Text> : null}
          {choices.alternatives.map((candidate) => renderCandidate(candidate, false))}
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: selected === null }}
            onPress={() => setSelected(null)}
            style={[styles.candidate, selected === null && styles.selected]}
          >
            <Text style={styles.candidateTitle}>{t('Không thuộc slide')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: selected === undefined || saving, busy: saving }}
            disabled={selected === undefined || saving}
            onPress={() => void confirm()}
            style={[styles.primaryButton, (selected === undefined || saving) && styles.disabled]}
          >
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{t('Xác nhận')}</Text>}
          </Pressable>
        </> : null}
      </View>
    </PhotoFormLayout>
  </>;
}

function syncLabel(capture: LocalCapture): string {
  if (capture.syncStatus === 'uploading') return t('Đang gửi chữ nhận dạng…');
  if (capture.syncStatus === 'failed') return t('Chờ thử lại');
  if (capture.syncStatus === 'blocked') return t('Cần xử lý thủ công');
  return t('Đang chờ đồng bộ');
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { gap: 12, padding: 16, paddingBottom: 40, backgroundColor: colors.background },
  flex: { flex: 1 },
  ocr: { color: colors.muted, fontSize: 13, lineHeight: 18, padding: 10, borderRadius: 10, backgroundColor: colors.surface },
  hint: { color: colors.muted, lineHeight: 20 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '800', marginTop: 4 },
  notice: { gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surface },
  noticeText: { color: colors.text },
  candidate: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  primaryCandidate: { flexDirection: 'column', alignItems: 'stretch' },
  selected: { borderWidth: 2, borderColor: colors.primary },
  thumb: { width: 96, aspectRatio: 16 / 10, borderRadius: 8, backgroundColor: colors.background },
  primaryThumb: { width: '100%', aspectRatio: 16 / 10, borderRadius: 10, backgroundColor: colors.background },
  candidateTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
  caption: { color: colors.muted, fontSize: 13, marginTop: 3 },
  badge: { color: colors.primary, fontWeight: '800', marginTop: 4 },
  outlineButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.primary },
  outlineText: { color: colors.primary, fontWeight: '800' },
  primaryButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.primary, marginTop: 6 },
  primaryText: { color: colors.onPrimary, fontWeight: '800', fontSize: 16 },
  disabled: { opacity: 0.5 }
});
