import { PhotoFormLayout } from '@/components/PhotoFormLayout';
import { WebPhotoPicker } from '@/components/WebPhotoPicker';
import { Alert } from '@/platform/alert';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { CameraView, type CameraCapturedPicture, useCameraPermissions } from 'expo-camera';
import { useRouter, useIsFocused } from 'expo-router';
import { saveCapture } from '@/features/capture/save-capture';
import { getSetting } from '@/db/settings.repository';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { refreshReviewReminder } from '@/reminders/review-reminder';
import { LAST_CAPTURE_COURSE_KEY, LAST_CAPTURE_WEEK_KEY } from '@/queue/capture-queue';

export default function CaptureScreen() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const camera = useRef<CameraView>(null);
  const isFocused = useIsFocused();
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [cameraAttempt, setCameraAttempt] = useState(0);
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [preview, setPreview] = useState<Pick<CameraCapturedPicture, 'uri' | 'width' | 'height'> | null>(null);
  const [subjectName, setSubjectName] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSetting('lastSubjectName').then((value) => {
      if (value) setSubjectName(value);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    setCameraReady(false);
  }, [isFocused, preview !== null, cameraAttempt]);

  async function askCameraPermission(): Promise<void> {
    setBusy(true);
    try { await requestPermission(); }
    catch { setCameraError(true); }
    finally { setBusy(false); }
  }

  function retryCamera(): void {
    setCameraError(false);
    setCameraReady(false);
    setCameraAttempt((attempt) => attempt + 1);
  }

  // Slide captures belong to a Course/Week; reopen the last one, or let the user pick a course.
  async function openSlideCapture(): Promise<void> {
    const [courseId, weekId] = await Promise.all([
      getSetting(LAST_CAPTURE_COURSE_KEY).catch(() => null),
      getSetting(LAST_CAPTURE_WEEK_KEY).catch(() => null)
    ]);
    if (courseId && weekId) router.push({ pathname: '/captures/new', params: { courseId, weekId } });
    else router.push('/(tabs)/courses');
  }

  async function takePicture(): Promise<void> {
    if (!camera.current || !cameraReady || !isFocused || busy) return;
    setBusy(true);
    try {
      const picture = await camera.current.takePictureAsync({ quality: 1, skipProcessing: false });
      setPreview(picture);
    } catch {
      Alert.alert(t("Không thể chụp ảnh"), t("Hãy thử lại và kiểm tra dung lượng thiết bị."));
    } finally {
      setBusy(false);
    }
  }

  async function persistPicture(): Promise<void> {
    if (!preview || busy) return;
    setBusy(true);
    try {
      await saveCapture({
        temporaryUri: preview.uri,
        width: preview.width,
        height: preview.height,
        subjectName,
        note
      });
      void refreshReviewReminder().catch(() => undefined);
      setPreview(null);
      setNote('');
      router.push('/(tabs)/library');
    } catch {
      Alert.alert(t("Chưa lưu được ảnh"), t("Ảnh chưa được ghi. Vui lòng kiểm tra bộ nhớ và thử lại."));
    } finally {
      setBusy(false);
    }
  }

  if (preview) {
    return (
      <PhotoFormLayout uri={preview.uri}>
        <View style={styles.form}>
          <TextInput
            accessibilityLabel={t("Môn học")}
            editable={!busy}
            value={subjectName}
            onChangeText={setSubjectName}
            placeholder={t("Môn học (mặc định: Chưa phân loại)")}
            placeholderTextColor={colors.muted}
            style={styles.input}
            maxLength={100}
          />
          <TextInput
            accessibilityLabel={t("Ghi chú")}
            editable={!busy}
            value={note}
            onChangeText={setNote}
            placeholder={t("Ghi chú một dòng — có thể bỏ qua")}
            placeholderTextColor={colors.muted}
            style={styles.input}
            maxLength={500}
          />
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} style={styles.secondaryButton} onPress={() => setPreview(null)} disabled={busy}>
              <Text style={styles.secondaryButtonText}>{t("Chụp lại")}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t("Lưu ảnh")} accessibilityState={{ disabled: busy, busy }} style={styles.primaryButton} onPress={persistPicture} disabled={busy}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>{t("Lưu ảnh")}</Text>}
            </Pressable>
          </View>
        </View>
      </PhotoFormLayout>
    );
  }

  if (!isFocused) return <View style={styles.cameraScreen} />;
  if (!permission) return <View style={styles.permission}>
    <ActivityIndicator color={colors.primary} />
    <Text style={styles.body}>{t('Đang kiểm tra camera…')}</Text>
    <WebPhotoPicker onPick={setPreview} disabled={busy} />
  </View>;
  if (!permission.granted) {
    return (
      <View style={styles.permission}>
        <Text style={styles.title}>{t("Cho phép dùng camera")}</Text>
        <Text style={styles.body}>{t("StudySnap chỉ dùng camera khi bạn chủ động chụp bài giảng.")}</Text>
        {cameraError && <Text accessibilityRole="alert" style={styles.body}>{t('Không mở được camera. Kiểm tra quyền truy cập hoặc chọn ảnh từ máy.')}</Text>}
        <WebPhotoPicker onPick={setPreview} disabled={busy} />
        <Pressable accessibilityRole="button" disabled={busy} style={[styles.primaryButton, styles.permissionButton]} onPress={() => void askCameraPermission()}>
          <Text style={styles.primaryButtonText}>{t("Cấp quyền camera")}</Text>
        </Pressable>
      </View>
    );
  }


  if (cameraError) return <View style={styles.permission}>
    <Text accessibilityRole="alert" style={styles.title}>{t('Không mở được camera')}</Text>
    <Text style={styles.body}>{t('Không mở được camera. Kiểm tra quyền truy cập hoặc chọn ảnh từ máy.')}</Text>
    <WebPhotoPicker onPick={setPreview} disabled={busy} />
    <Pressable accessibilityRole="button" style={[styles.primaryButton, styles.permissionButton]} onPress={retryCamera}>
      <Text style={styles.primaryButtonText}>{t('Thử lại')}</Text>
    </Pressable>
  </View>;

  return (
    <View style={styles.cameraScreen}>
      <CameraView key={cameraAttempt} ref={camera} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setCameraReady(true)} onMountError={() => { setCameraReady(false); setCameraError(true); }} />
      <View style={styles.cameraOverlay}>
        <Pressable accessibilityRole="button" style={styles.slideModeButton} onPress={() => void openSlideCapture()}>
          <Text style={styles.captureHintText}>{t('Chụp gắn slide môn học')}</Text>
        </Pressable>
        <WebPhotoPicker onPick={setPreview} disabled={busy} />
        <View style={styles.captureHint}>
          {!cameraReady && <Text accessibilityLiveRegion="polite" style={styles.captureHintText}>{t('Đang mở camera…')}</Text>}
          <Text style={styles.captureHintText}>{t("Giữ rõ nội dung cần ôn")}</Text>
          <Text style={styles.privacyHint}>{t("Tránh chụp khuôn mặt và thông tin cá nhân")}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("Chụp ảnh")}
          style={styles.shutterOuter}
          onPress={takePicture}
          disabled={busy || !cameraReady}
          accessibilityState={{ disabled: busy || !cameraReady }}
        >
          <View style={styles.shutterInner} />
        </Pressable>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  permissionButton: { flex: 0, minWidth: 180 },
  cameraScreen: { flex: 1, backgroundColor: '#000' },
  cameraOverlay: { flex: 1, justifyContent: 'space-between', alignItems: 'center', paddingVertical: 28 },
  captureHint: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.overlay },
  captureHintText: { color: '#fff', fontWeight: '600' },
  slideModeButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: '#fff', backgroundColor: colors.overlay },
  privacyHint: { color: '#fff', fontSize: 12, marginTop: 2 },
  shutterOuter: { width: 78, height: 78, borderRadius: 39, padding: 6, borderWidth: 3, borderColor: '#fff' },
  shutterInner: { flex: 1, borderRadius: 32, backgroundColor: '#fff' },
  form: { gap: 10, padding: 16, backgroundColor: colors.surface },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: colors.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  primaryButton: { flex: 1, minWidth: 120, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primary, paddingHorizontal: 18 },
  primaryButtonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
  secondaryButton: { flex: 1, minWidth: 120, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  secondaryButtonText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  permission: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14, padding: 28, backgroundColor: colors.background },
  title: { color: colors.text, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  body: { color: colors.muted, fontSize: 16, lineHeight: 24, textAlign: 'center' }
});
