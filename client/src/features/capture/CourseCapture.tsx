import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, type CameraCapturedPicture, useCameraPermissions } from 'expo-camera';
import { useIsFocused } from 'expo-router';
import { recognizeOnServer } from '@/api/captures';
import type { CourseMode } from '@/api/courses';
import { PhotoFormLayout } from '@/components/PhotoFormLayout';
import { WebPhotoPicker } from '@/components/WebPhotoPicker';
import { setSetting } from '@/db/settings.repository';
import { t } from '@/i18n/core';
import { Alert } from '@/platform/alert';
import { isVisionOcrAvailable, recognizeText } from '@/platform/vision-ocr';
import { enqueueCapture, LAST_CAPTURE_COURSE_KEY, LAST_CAPTURE_WEEK_KEY, processCaptureQueue } from '@/queue/capture-queue';
import { processDeviceCardGenerations } from '@/queue/device-card-generation';
import { readCaptureText } from './capture-ocr';
import { getOcrMode, type OcrMode } from '@/settings/ocr-mode';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

type Preview = Pick<CameraCapturedPicture, 'uri' | 'width' | 'height'>;

/**
 * Camera → preview → on-device OCR → capture outbox for one Course/Week. Used by the Capture tab
 * (with a target picker in `header`) and by /captures/new. A FULL capture then waits for its slide
 * to be confirmed; a PHOTO_NOTES capture is final and its cards are generated straight away.
 */
export function CourseCapture({ courseId, weekId, mode, label, header, onSaved }: {
  courseId: string;
  weekId: string;
  mode: CourseMode;
  label: string;
  /** Shown above the camera and on the permission screen, e.g. the button that changes the course. */
  header?: ReactNode;
  onSaved: (captureId: string) => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const isFocused = useIsFocused();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [cameraAttempt, setCameraAttempt] = useState(0);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'idle' | 'shooting' | 'reading'>('idle');
  const [ocrMode, setOcrMode] = useState<OcrMode>('APPLE_VISION');
  const notes = mode === 'PHOTO_NOTES';
  const onServer = ocrMode === 'CLAUDE_CLI';

  useEffect(() => { setCameraReady(false); }, [isFocused, preview !== null, cameraAttempt]);
  useEffect(() => { if (isFocused) void getOcrMode().then(setOcrMode).catch(() => undefined); }, [isFocused]);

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
    if (!preview || busy !== 'idle') return;
    setBusy('reading');
    try {
      const photo = preview;
      const { ocr, serverFailed } = await readCaptureText(ocrMode, {
        server: () => recognizeOnServer(photo),
        vision: () => recognizeText(photo.uri)
      });
      if (serverFailed) Alert.alert(t('Đã đọc chữ trên máy'), t('Claude Agent (server) chưa dùng được lúc này nên ảnh được đọc bằng Apple Vision.'));
      const id = await enqueueCapture({
        mode,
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
      // Offline is fine: the capture stays queued and the detail screen shows it as waiting.
      await processCaptureQueue().catch(() => undefined);
      // With Apple Intelligence the server waits for this iPhone to write the drafts.
      if (notes) void processDeviceCardGenerations().catch(() => undefined);
      setPreview(null);
      setNote('');
      setBusy('idle');
      onSaved(id);
    } catch {
      Alert.alert(t('Chưa lưu được ảnh'), t('Ảnh chưa được ghi. Vui lòng kiểm tra bộ nhớ và thử lại.'));
      setBusy('idle');
    }
  }

  if (preview) {
    return <PhotoFormLayout uri={preview.uri}>
      <View style={styles.form}>
        <Text style={styles.context}>{label}</Text>
        {!isVisionOcrAvailable && !onServer ? <Text style={styles.hint}>{notes
          ? t('Thiết bị này không nhận dạng chữ được; ảnh vẫn được lưu nhưng không tạo được thẻ.')
          : t('Thiết bị này không nhận dạng chữ được; bạn sẽ tự chọn slide.')}</Text> : null}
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
        <Text style={styles.hint}>{onServer
          ? t('Ảnh được gửi lên máy chủ để Claude Agent (server) đọc chữ rồi bỏ đi, không lưu lại. Ảnh gốc vẫn chỉ lưu trên máy.')
          : notes
          ? t('Ảnh chỉ lưu trên máy; StudySnap chỉ gửi phần chữ nhận dạng được để tạo thẻ và cho gia sư.')
          : t('Ảnh chỉ lưu trên máy; StudySnap chỉ gửi phần chữ nhận dạng được để tìm slide.')}</Text>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" disabled={busy !== 'idle'} style={styles.secondaryButton} onPress={() => setPreview(null)}>
            <Text style={styles.secondaryText}>{t('Chụp lại')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ busy: busy === 'reading' }} disabled={busy !== 'idle'} style={styles.primaryButton} onPress={() => void save()}>
            {busy === 'reading'
              ? <View style={styles.row}><ActivityIndicator color={colors.onPrimary} /><Text style={styles.primaryText}>{t('Đang nhận dạng chữ…')}</Text></View>
              : <Text style={styles.primaryText}>{notes ? t('Lưu ảnh') : t('Lưu và tìm slide')}</Text>}
          </Pressable>
        </View>
      </View>
    </PhotoFormLayout>;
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
      {permission && !permission.granted ? <Pressable accessibilityRole="button" style={[styles.primaryButton, styles.centerButton]} onPress={() => void requestPermission().catch(() => setCameraError(true))}>
        <Text style={styles.primaryText}>{t('Cấp quyền camera')}</Text>
      </Pressable> : null}
      {cameraError ? <Pressable accessibilityRole="button" style={[styles.primaryButton, styles.centerButton]} onPress={() => { setCameraError(false); setCameraAttempt((attempt) => attempt + 1); }}>
        <Text style={styles.primaryText}>{t('Thử lại')}</Text>
      </Pressable> : null}
    </View>;
  }

  return <View style={styles.cameraScreen}>
    <CameraView key={cameraAttempt} ref={camera} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setCameraReady(true)} onMountError={() => { setCameraReady(false); setCameraError(true); }} />
    <View style={styles.overlay}>
      <View style={styles.top}>
        {header}
        <WebPhotoPicker onPick={setPreview} disabled={busy !== 'idle'} />
        <View style={styles.captureHint}>
          {!header ? <Text style={styles.captureHintText}>{label}</Text> : null}
          {!cameraReady ? <Text accessibilityLiveRegion="polite" style={styles.captureHintText}>{t('Đang mở camera…')}</Text> : null}
          <Text style={styles.captureHintText}>{notes ? t('Chụp thẳng, rõ chữ trên vở hoặc bảng') : t('Chụp thẳng, rõ chữ trên slide hoặc bảng')}</Text>
          <Text style={styles.privacyHint}>{t('Tránh chụp khuôn mặt và thông tin cá nhân')}</Text>
        </View>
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

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28, backgroundColor: colors.background },
  body: { color: colors.muted, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  cameraScreen: { flex: 1, backgroundColor: '#000' },
  overlay: { flex: 1, justifyContent: 'space-between', alignItems: 'center', paddingVertical: 28 },
  top: { alignItems: 'center', gap: 10 },
  captureHint: { alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.overlay },
  captureHintText: { color: '#fff', fontWeight: '600' },
  privacyHint: { color: '#fff', fontSize: 13, marginTop: 2 },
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
  secondaryText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  centerButton: { flex: 0, minWidth: 180 }
});
