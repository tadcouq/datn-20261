import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { CameraView, type CameraCapturedPicture, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { saveCapture } from '@/features/capture/save-capture';
import { getSetting } from '@/db/settings.repository';
import { colors } from '@/theme/colors';
import { refreshReviewReminder } from '@/reminders/review-reminder';

export default function CaptureScreen() {
  const camera = useRef<CameraView>(null);
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [preview, setPreview] = useState<CameraCapturedPicture | null>(null);
  const [subjectName, setSubjectName] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSetting('lastSubjectName').then((value) => {
      if (value) setSubjectName(value);
    }).catch(() => undefined);
  }, []);

  if (!permission) return <View style={styles.permission} />;
  if (!permission.granted) {
    return (
      <View style={styles.permission}>
        <Text style={styles.title}>Cho phép dùng camera</Text>
        <Text style={styles.body}>StudySnap chỉ dùng camera khi bạn chủ động chụp bài giảng.</Text>
        <Pressable style={styles.primaryButton} onPress={requestPermission}>
          <Text style={styles.primaryButtonText}>Cấp quyền camera</Text>
        </Pressable>
      </View>
    );
  }

  async function takePicture(): Promise<void> {
    if (!camera.current || busy) return;
    setBusy(true);
    try {
      const picture = await camera.current.takePictureAsync({ quality: 1, skipProcessing: false });
      setPreview(picture);
    } catch {
      Alert.alert('Không thể chụp ảnh', 'Hãy thử lại và kiểm tra dung lượng thiết bị.');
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
      Alert.alert('Chưa lưu được ảnh', 'Ảnh chưa được ghi. Vui lòng kiểm tra bộ nhớ và thử lại.');
    } finally {
      setBusy(false);
    }
  }

  if (preview) {
    return (
      <KeyboardAvoidingView
        style={styles.previewScreen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Image source={{ uri: preview.uri }} style={styles.previewImage} resizeMode="contain" />
        <View style={styles.form}>
          <TextInput
            value={subjectName}
            onChangeText={setSubjectName}
            placeholder="Môn học (mặc định: Chưa phân loại)"
            placeholderTextColor={colors.muted}
            style={styles.input}
            maxLength={100}
          />
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Ghi chú một dòng — có thể bỏ qua"
            placeholderTextColor={colors.muted}
            style={styles.input}
            maxLength={500}
          />
          <View style={styles.actions}>
            <Pressable style={styles.secondaryButton} onPress={() => setPreview(null)} disabled={busy}>
              <Text style={styles.secondaryButtonText}>Chụp lại</Text>
            </Pressable>
            <Pressable style={styles.primaryButton} onPress={persistPicture} disabled={busy}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Lưu ảnh</Text>}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={styles.cameraScreen}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
      <View style={styles.cameraOverlay}>
        <View style={styles.captureHint}>
          <Text style={styles.captureHintText}>Giữ rõ nội dung cần ôn</Text>
          <Text style={styles.privacyHint}>Tránh chụp khuôn mặt và thông tin cá nhân</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Chụp ảnh"
          style={styles.shutterOuter}
          onPress={takePicture}
          disabled={busy}
        >
          <View style={styles.shutterInner} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cameraScreen: { flex: 1, backgroundColor: '#000' },
  cameraOverlay: { flex: 1, justifyContent: 'space-between', alignItems: 'center', paddingVertical: 28 },
  captureHint: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.overlay },
  captureHintText: { color: '#fff', fontWeight: '600' },
  privacyHint: { color: '#fff', fontSize: 12, marginTop: 2 },
  shutterOuter: { width: 78, height: 78, borderRadius: 39, padding: 6, borderWidth: 3, borderColor: '#fff' },
  shutterInner: { flex: 1, borderRadius: 32, backgroundColor: '#fff' },
  previewScreen: { flex: 1, backgroundColor: '#101510' },
  previewImage: { flex: 1, width: '100%' },
  form: { gap: 10, padding: 16, backgroundColor: colors.surface },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: colors.text },
  actions: { flexDirection: 'row', gap: 12 },
  primaryButton: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primary, paddingHorizontal: 18 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  secondaryButton: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  secondaryButtonText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  permission: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14, padding: 28, backgroundColor: colors.background },
  title: { color: colors.text, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  body: { color: colors.muted, fontSize: 16, lineHeight: 24, textAlign: 'center' }
});
