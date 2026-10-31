import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, type CameraCapturedPicture, useCameraPermissions } from 'expo-camera';
import { Stack, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { PhotoFormLayout } from '@/components/PhotoFormLayout';
import { WebPhotoPicker } from '@/components/WebPhotoPicker';
import { getCachedCourse } from '@/db/course.repository';
import { setSetting } from '@/db/settings.repository';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { isVisionOcrAvailable, recognizeText } from '@/platform/vision-ocr';
import { enqueueCapture, LAST_CAPTURE_COURSE_KEY, LAST_CAPTURE_WEEK_KEY, processCaptureQueue } from '@/queue/capture-queue';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

type Preview = Pick<CameraCapturedPicture, 'uri' | 'width' | 'height'>;

export default function NewSlideCaptureScreen() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const isFocused = useIsFocused();
  const params = useLocalSearchParams<{ courseId?: string; weekId?: string }>();
  const courseId = first(params.courseId);
  const weekId = first(params.weekId);
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'idle' | 'shooting' | 'reading'>('idle');
  const [label, setLabel] = useState('');

  useEffect(() => {
    if (!courseId || !weekId) return;
    getCachedCourse(courseId).then((course) => {
      const week = course?.weeks.find((item) => item.id === weekId);
      if (course && week) setLabel(`${course.title} · ${week.title}`);
    }).catch(() => undefined);
  }, [courseId, weekId]);

  useEffect(() => { setCameraReady(false); }, [isFocused, preview !== null]);

  if (!courseId || !weekId) {
    return <View style={styles.center}>
      <Text style={styles.body}>{t('Hãy chọn môn học và tuần trước khi chụp slide.')}</Text>
      <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={() => router.replace('/(tabs)/courses')}>
        <Text style={styles.primaryText}>{t('Mở danh sách môn học')}</Text>
      </Pressable>
    </View>;
  }

  async function takePicture(): Promise<void> {
    if (!camera.current || !cameraReady || busy !== 'idle') return;
    setBusy('shooting');
    try {
      setPreview(await camera.current.takePictureAsync({ quality: 0.9, skipProcessing: false }));
    } catch {
      Alert.alert(t('Không thể chụp ảnh'), t('Hãy thử lại và kiểm tra dung lượng thiết bị.'));
    } finally {
      setBusy('idle');
    }
  }

  async function save(): Promise<void> {
    if (!preview || busy !== 'idle' || !courseId || !weekId) return;
    setBusy('reading');
    try {
      const ocr = await recognizeText(preview.uri);
      const id = await enqueueCapture({
        courseId,
        weekId,
        uri: preview.uri,
        ocrText: ocr.text,
        ocrSource: ocr.source,
        ocrConfidence: ocr.confidence,
        note,
        takenAt: new Date().toISOString()
      });
      await Promise.all([
        setSetting(LAST_CAPTURE_COURSE_KEY, courseId),
        setSetting(LAST_CAPTURE_WEEK_KEY, weekId)
      ]).catch(() => undefined);
      // Offline is fine: the capture stays queued and the confirm screen shows it as waiting.
      await processCaptureQueue().catch(() => undefined);
      router.replace({ pathname: '/captures/[captureId]', params: { captureId: id } });
    } catch {
      Alert.alert(t('Chưa lưu được ảnh'), t('Ảnh chưa được ghi. Vui lòng kiểm tra bộ nhớ và thử lại.'));
      setBusy('idle');
    }
  }

  const header = <Stack.Screen options={{ headerShown: true, title: t('Chụp slide') }} />;

  if (preview) {
    return <>
      {header}
      <PhotoFormLayout uri={preview.uri}>
        <View style={styles.form}>
          {label ? <Text style={styles.context}>{label}</Text> : null}
          {!isVisionOcrAvailable ? <Text style={styles.hint}>{t('Thiết bị này không nhận dạng chữ được; bạn sẽ tự chọn slide.')}</Text> : null}
          <TextInput
            accessibilityLabel={t('Ghi chú')}
            editable={busy === 'idle'}
            value={note}
            onChangeText={setNote}
            placeholder={t('Ghi chú một dòng — có thể bỏ qua')}
            placeholderTextColor={colors.muted}
            style={styles.input}
            maxLength={500}
          />
          <Text style={styles.hint}>{t('Ảnh chỉ lưu trên máy; StudySnap chỉ gửi phần chữ nhận dạng được để tìm slide.')}</Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" disabled={busy !== 'idle'} style={styles.secondaryButton} onPress={() => setPreview(null)}>
              <Text style={styles.secondaryText}>{t('Chụp lại')}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ busy: busy === 'reading' }} disabled={busy !== 'idle'} style={styles.primaryButton} onPress={() => void save()}>
              {busy === 'reading'
                ? <View style={styles.row}><ActivityIndicator color={colors.onPrimary} /><Text style={styles.primaryText}>{t('Đang nhận dạng chữ…')}</Text></View>
                : <Text style={styles.primaryText}>{t('Lưu và tìm slide')}</Text>}
            </Pressable>
          </View>
        </View>
      </PhotoFormLayout>
    </>;
  }

  if (!isFocused) return <View style={styles.cameraScreen} />;
  if (!permission || !permission.granted || cameraError) {
    return <View style={styles.center}>
      {header}
      {!permission ? <ActivityIndicator color={colors.primary} /> : null}
      <Text style={styles.body}>{cameraError
        ? t('Không mở được camera. Kiểm tra quyền truy cập hoặc chọn ảnh từ máy.')
        : t('StudySnap chỉ dùng camera khi bạn chủ động chụp bài giảng.')}</Text>
      <WebPhotoPicker onPick={setPreview} disabled={busy !== 'idle'} />
      {permission && !permission.granted ? <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={() => void requestPermission()}>
        <Text style={styles.primaryText}>{t('Cấp quyền camera')}</Text>
      </Pressable> : null}
      {cameraError ? <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={() => setCameraError(false)}>
        <Text style={styles.primaryText}>{t('Thử lại')}</Text>
      </Pressable> : null}
    </View>;
  }

  return <View style={styles.cameraScreen}>
    {header}
    <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setCameraReady(true)} onMountError={() => setCameraError(true)} />
    <View style={styles.overlay}>
      <View style={styles.captureHint}>
        {label ? <Text style={styles.captureHintText}>{label}</Text> : null}
        <Text style={styles.captureHintText}>{t('Chụp thẳng, rõ chữ trên slide hoặc bảng')}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Chụp ảnh')}
        accessibilityState={{ disabled: busy !== 'idle' || !cameraReady }}
        disabled={busy !== 'idle' || !cameraReady}
        style={styles.shutterOuter}
        onPress={() => void takePicture()}
      >
        <View style={styles.shutterInner} />
      </Pressable>
    </View>
  </View>;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28, backgroundColor: colors.background },
  body: { color: colors.muted, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  cameraScreen: { flex: 1, backgroundColor: '#000' },
  overlay: { flex: 1, justifyContent: 'space-between', alignItems: 'center', paddingVertical: 28 },
  captureHint: { alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.overlay },
  captureHintText: { color: '#fff', fontWeight: '600' },
  shutterOuter: { width: 78, height: 78, borderRadius: 39, padding: 6, borderWidth: 3, borderColor: '#fff' },
  shutterInner: { flex: 1, borderRadius: 32, backgroundColor: '#fff' },
  form: { gap: 10, padding: 16, backgroundColor: colors.surface },
  context: { color: colors.text, fontSize: 16, fontWeight: '800' },
  hint: { color: colors.muted, lineHeight: 19 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: colors.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  primaryButton: { flex: 1, minWidth: 140, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primary, paddingHorizontal: 18 },
  primaryText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
  secondaryButton: { flex: 1, minWidth: 120, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  secondaryText: { color: colors.text, fontSize: 16, fontWeight: '600' }
});
