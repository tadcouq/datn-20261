import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import {
  deleteAiProvider,
  getAiProvider,
  saveAiProvider,
  testAiProvider,
  type AiProviderConfig,
  type AiProviderTestResult
} from '@/api/ai-provider';
import { ApiError } from '@/api/http';
import { DataState } from '@/components/DataState';
import { SettingsBackButton } from '@/components/SettingsBackButton';
import { Button, Card, StatusBadge } from '@/components/ui';
import { useLocalResource } from '@/components/useLocalResource';
import {
  AI_PROVIDER_OPTIONS,
  APPLE_ON_DEVICE,
  APPLE_ON_DEVICE_LABEL,
  APPLE_PCC,
  APPLE_PCC_LABEL,
  aiErrorMessage,
  appleRuntime,
  buildAiProviderDraft,
  canReuseStoredKey,
  providerLabel,
  providerOption,
  type AiProviderForm,
  type AiProviderKind,
  type AppleProviderKind
} from '@/domain/ai-provider';
import { unavailableReasonMessage, type AppleRuntime, type DeviceAiAvailability } from '@/domain/device-cards';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { appleAiAvailability } from '@/platform/apple-llm';
import { getOcrMode, saveOcrMode, type OcrMode } from '@/settings/ocr-mode';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

const isKind = (value: string | null): value is AiProviderKind =>
  appleRuntime(value) !== null || AI_PROVIDER_OPTIONS.some((option) => option.kind === value);

const APPLE_CHOICES: readonly { kind: AppleProviderKind; runtime: AppleRuntime; label: string }[] = [
  { kind: APPLE_ON_DEVICE, runtime: 'ON_DEVICE', label: APPLE_ON_DEVICE_LABEL },
  { kind: APPLE_PCC, runtime: 'PCC', label: APPLE_PCC_LABEL }
];

type AppleAvailability = Record<AppleRuntime, DeviceAiAvailability | null>;

const OCR_CHOICES: readonly { mode: OcrMode; label: string }[] = [
  { mode: 'APPLE_VISION', label: 'Apple Vision (trên máy)' },
  { mode: 'CLAUDE_CLI', label: 'Claude Agent (server)' }
];

function initialForm(config: AiProviderConfig | null): AiProviderForm {
  if (config?.source === 'USER' && isKind(config.provider)) {
    return { provider: config.provider, model: config.model ?? '', apiKey: '', baseUrl: config.baseUrl ?? '' };
  }
  return { provider: 'ANTHROPIC', model: providerOption('ANTHROPIC')!.defaultModel, apiKey: '', baseUrl: '' };
}

export default function AiProviderScreen() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [form, setForm] = useState<AiProviderForm | null>(null);
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);
  const [busy, setBusy] = useState<'test' | 'save' | 'delete' | null>(null);
  const [result, setResult] = useState<AiProviderTestResult | null>(null);
  const [apple, setApple] = useState<AppleAvailability>({ ON_DEVICE: null, PCC: null });
  const [ocrMode, setOcrMode] = useState<OcrMode>('APPLE_VISION');

  useEffect(() => { void getOcrMode().then(setOcrMode).catch(() => undefined); }, []);

  useEffect(() => {
    void Promise.all([appleAiAvailability('ON_DEVICE'), appleAiAvailability('PCC')])
      .then(([onDevice, pcc]) => setApple({ ON_DEVICE: onDevice, PCC: pcc }));
  }, []);

  const read = useCallback(async () => {
    const config = await getAiProvider();
    setForm((current) => current ?? initialForm(config));
    return config;
  }, []);
  const { data: config, setData: setConfig, loading, error, reload } = useLocalResource<AiProviderConfig | null>(read, null);

  if (!config || !form) {
    return <>
      <Stack.Screen options={{ headerShown: true, title: t('AI provider'), headerBackVisible: false, headerLeft: () => <SettingsBackButton fallback="/settings" /> }} />
      <DataState loading={loading && !error} message={t('Không tải được cấu hình AI provider.')} onRetry={() => void reload()} />
    </>;
  }
  const current = config;
  const currentForm = form;
  const option = providerOption(currentForm.provider);
  // The form's Apple runtime, if an Apple choice is selected: no model, key or test then.
  const formRuntime = appleRuntime(currentForm.provider);
  const onDevice = formRuntime !== null;
  const formApple = formRuntime ? apple[formRuntime] : null;
  const appleReady = formApple?.available === true;
  const storedRuntime = current.source === 'USER' ? appleRuntime(current.provider) : null;
  const usingApple = storedRuntime !== null;
  const storedApple = storedRuntime ? apple[storedRuntime] : null;
  const reuseKey = canReuseStoredKey(currentForm, current);

  function update(patch: Partial<AiProviderForm>): void {
    setForm({ ...currentForm, ...patch });
    setFieldError(null);
    setResult(null);
  }

  function chooseProvider(kind: AiProviderKind): void {
    const sameAsStored = current.source === 'USER' && current.provider === kind;
    update({
      provider: kind,
      model: sameAsStored ? current.model ?? '' : providerOption(kind)?.defaultModel ?? '',
      baseUrl: sameAsStored ? current.baseUrl ?? '' : '',
      apiKey: ''
    });
  }

  function draftOrError() {
    const built = buildAiProviderDraft(currentForm, current);
    if (!built.ok) {
      setFieldError({ field: built.field, message: built.message });
      return null;
    }
    return built.draft;
  }

  function showFailure(cause: unknown, title: string): void {
    const message = cause instanceof ApiError ? t(aiErrorMessage(cause.code)) : t('Vui lòng thử lại.');
    if (cause instanceof ApiError && ['AI_KEY_REQUIRED', 'AI_BASE_URL_UNSAFE'].includes(cause.code)) {
      setFieldError({ field: cause.code === 'AI_KEY_REQUIRED' ? 'apiKey' : 'baseUrl', message: aiErrorMessage(cause.code) });
    }
    Alert.alert(title, message);
  }

  async function runTest(): Promise<void> {
    const draft = draftOrError();
    if (!draft) return;
    setBusy('test');
    setResult(null);
    try {
      setResult(await testAiProvider(draft));
    } catch (cause) {
      showFailure(cause, t('Chưa kiểm tra được'));
    } finally {
      setBusy(null);
    }
  }

  async function save(): Promise<void> {
    const draft = draftOrError();
    if (!draft) return;
    setBusy('save');
    try {
      const saved = await saveAiProvider(draft);
      setConfig(saved);
      // Never keep the key in memory once the server has it.
      setForm({ ...currentForm, apiKey: '' });
      Alert.alert(t('Đã lưu'), draft.provider === APPLE_ON_DEVICE
        ? t('Thẻ mới sẽ được tạo bằng Apple Intelligence ngay trên iPhone này.')
        : draft.provider === APPLE_PCC
          ? t('Thẻ mới sẽ được tạo bằng Apple Intelligence qua Private Cloud Compute.')
          : t('Thẻ mới sẽ được tạo bằng provider này.'));
    } catch (cause) {
      showFailure(cause, t('Chưa lưu được'));
    } finally {
      setBusy(null);
    }
  }

  function confirmDelete(): void {
    Alert.alert(usingApple ? t('Ngừng dùng Apple Intelligence?') : t('Xoá API key?'), usingApple
      ? t('Thẻ mới sẽ dùng provider mặc định của máy chủ nếu có.')
      : t('Key sẽ bị xoá khỏi máy chủ. Thẻ mới sẽ dùng provider mặc định nếu có.'), [
      { text: t('Hủy'), style: 'cancel' },
      { text: t('Xoá'), style: 'destructive', onPress: () => void remove() }
    ]);
  }

  async function remove(): Promise<void> {
    setBusy('delete');
    try {
      await deleteAiProvider();
      const fresh = await getAiProvider();
      setConfig(fresh);
      setForm(initialForm(fresh));
      setResult(null);
    } catch (cause) {
      showFailure(cause, t('Chưa xoá được'));
    } finally {
      setBusy(null);
    }
  }

  function chooseOcr(mode: OcrMode): void {
    setOcrMode(mode);
    void saveOcrMode(mode).catch(() => Alert.alert(t('Chưa lưu được'), t('Vui lòng thử lại.')));
  }

  const errorFor = (field: string) => fieldError?.field === field
    ? <Text accessibilityRole="alert" style={styles.error}>{t(fieldError.message)}</Text>
    : null;

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: true, title: t('AI provider'), headerBackVisible: false, headerLeft: () => <SettingsBackButton fallback="/settings" /> }} />
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.screen}>
        <Card>
          <Text style={styles.title}>{t('Đang dùng')}</Text>
          {usingApple
            ? <>
              <StatusBadge tone="success" label={storedRuntime === 'PCC' ? t('Apple Private Cloud') : t('Chạy trên iPhone')} />
              <Text style={styles.body}>{t(storedRuntime === 'PCC' ? APPLE_PCC_LABEL : APPLE_ON_DEVICE_LABEL)}</Text>
              {storedApple && !storedApple.available && <Text style={styles.error}>{t(unavailableReasonMessage(storedApple.reason, storedRuntime!))}</Text>}
            </>
            : current.source === 'USER'
            ? <>
              <StatusBadge tone="success" label={t('API key của bạn')} />
              <Text style={styles.body}>{t(providerLabel(current.provider))} · {current.model} · ••••{current.keyLast4}</Text>
            </>
            : current.source === 'SYSTEM'
              ? <>
                <StatusBadge tone="neutral" label={t('Provider mặc định của máy chủ')} />
                <Text style={styles.body}>{t(providerLabel(current.provider))} · {current.model}</Text>
              </>
              : <>
                <StatusBadge tone="warning" label={t('Chưa có provider')} />
                <Text style={styles.body}>{t('Nhập API key bên dưới để AI tạo thẻ từ ảnh chụp slide.')}</Text>
              </>}
          {!current.keysEnabled && !onDevice && <Text style={styles.error}>{t('Máy chủ chưa bật lưu API key nên chưa thể dùng key riêng.')}</Text>}
          <Text style={styles.hint}>{t('Chỉ chữ nhận dạng từ ảnh và chữ trên slide được gửi tới provider. Ảnh và ghi chú không rời máy. Key được mã hoá trên máy chủ và không bao giờ hiển thị lại.')}</Text>
        </Card>

        <Card>
          <Text style={styles.title}>{t('Provider')}</Text>
          <View accessibilityRole="radiogroup" style={styles.chips}>
            {AI_PROVIDER_OPTIONS.map((item) => {
              const selected = item.kind === currentForm.provider;
              return <Pressable
                key={item.kind}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => chooseProvider(item.kind)}
                style={[styles.chip, selected && { borderColor: colors.primary, backgroundColor: colors.background }]}
              >
                <Text style={[styles.chipText, selected && { color: colors.primary }]}>{item.label}</Text>
              </Pressable>;
            })}
            {APPLE_CHOICES.map((choice) => {
              const selected = currentForm.provider === choice.kind;
              const availability = apple[choice.runtime];
              // Selectable when supported, or when already stored so the user can still see it.
              const enabled = availability?.available === true || current.provider === choice.kind;
              return <Pressable
                key={choice.kind}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: !enabled }}
                accessibilityHint={enabled ? undefined : t(unavailableReasonMessage(availability?.reason ?? null, choice.runtime))}
                disabled={!enabled}
                onPress={() => chooseProvider(choice.kind)}
                style={[styles.chip, selected && { borderColor: colors.primary, backgroundColor: colors.background }, !enabled && styles.chipDisabled]}
              >
                <Text style={[styles.chipText, selected && { color: colors.primary }, !enabled && { color: colors.muted }]}>{t(choice.label)}</Text>
              </Pressable>;
            })}
          </View>
          {APPLE_CHOICES.map((choice) => {
            const availability = apple[choice.runtime];
            if (!availability || availability.available || current.provider === choice.kind || currentForm.provider === choice.kind) return null;
            return <Text key={choice.kind} style={styles.hint}>{t(choice.label)}: {t(unavailableReasonMessage(availability.reason, choice.runtime))}</Text>;
          })}

          {onDevice ? <>
            {formRuntime === 'PCC'
              ? <Text style={styles.hint}>{t('Không cần API key, miễn phí trong hạn mức hằng ngày của Apple. Chữ trên slide và ảnh chụp được gửi tới Private Cloud Compute của Apple để tạo thẻ; theo Apple, dữ liệu không bị lưu lại. Máy chủ StudySnap chỉ nhận thẻ đã tạo.')}</Text>
              : <Text style={styles.hint}>{t('Không cần API key, miễn phí. Chữ trên slide và ảnh chụp không rời iPhone; máy chủ chỉ nhận thẻ đã tạo. Model trên máy nhỏ hơn nên thẻ có thể kém chính xác hơn — hãy duyệt kỹ.')}</Text>}
            {formApple?.available && !formApple.supportsVietnamese && <Text style={styles.error}>{formRuntime === 'PCC'
              ? t('Private Cloud Compute chưa báo hỗ trợ tiếng Việt. Slide tiếng Việt có thể không tạo được thẻ.')
              : t('Apple Intelligence trên máy này chưa hỗ trợ tiếng Việt (cần iOS 26.1). Slide tiếng Việt có thể không tạo được thẻ.')}</Text>}
            {formApple && !formApple.available && <Text style={styles.error}>{t(unavailableReasonMessage(formApple.reason, formRuntime!))}</Text>}
          </> : <>
          {currentForm.provider === 'DEEPSEEK' && <Text style={styles.hint}>{t('Chữ trên slide và chữ nhận dạng từ ảnh được gửi tới máy chủ DeepSeek (đặt tại Trung Quốc). Không dùng cho tài liệu nhạy cảm.')}</Text>}

          <Text style={styles.label}>{t('Model')}</Text>
          <TextInput
            accessibilityLabel={t('Model')}
            style={styles.input}
            value={currentForm.model}
            onChangeText={(model) => update({ model })}
            placeholder={t('Tên model của provider')}
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={100}
          />
          {errorFor('model')}

          {option?.needsBaseUrl && <>
            <Text style={styles.label}>{t('Base URL')}</Text>
            <TextInput
              accessibilityLabel={t('Base URL')}
              style={styles.input}
              value={currentForm.baseUrl}
              onChangeText={(baseUrl) => update({ baseUrl })}
              placeholder="https://api.example.com/v1"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              maxLength={300}
            />
            <Text style={styles.hint}>{t('Chỉ HTTPS tới máy chủ công khai; địa chỉ mạng nội bộ bị chặn.')}</Text>
            {errorFor('baseUrl')}
          </>}

          <View style={styles.keyHeader}>
            <Text style={styles.label}>{t('API key')}</Text>
            {option?.keyUrl && <Pressable accessibilityRole="link" hitSlop={8} onPress={() => void Linking.openURL(option.keyUrl!)}>
              <Text style={[styles.label, { color: colors.primary }]}>{t('Lấy API key ↗')}</Text>
            </Pressable>}
          </View>
          <TextInput
            accessibilityLabel={t('API key')}
            style={styles.input}
            value={currentForm.apiKey}
            onChangeText={(apiKey) => update({ apiKey })}
            placeholder={reuseKey ? t('Để trống để giữ key ••••{0}', { 0: current.keyLast4 ?? '' }) : t('Dán API key')}
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            textContentType="password"
            maxLength={400}
          />
          {errorFor('apiKey')}
          </>}

          {result && <View accessibilityLiveRegion="polite" style={styles.result}>
            <StatusBadge tone={result.ok ? 'success' : 'danger'} label={result.ok ? t('Kết nối tốt') : t('Kiểm tra thất bại')} />
            <Text style={styles.body}>
              {result.ok
                ? t('{0} ms · tạo được {1} thẻ mẫu', { 0: result.latencyMs, 1: result.cardCount })
                : t(aiErrorMessage(result.errorCode))}
            </Text>
            {!result.ok && result.message ? <Text style={styles.hint}>{result.message}</Text> : null}
          </View>}

          <View style={styles.actions}>
            {!onDevice && <Button label={t('Kiểm tra')} icon="bolt.horizontal" variant="outline" loading={busy === 'test'} disabled={busy !== null} onPress={() => void runTest()} style={styles.flex} />}
            <Button label={t('Lưu')} icon="checkmark" loading={busy === 'save'}
              disabled={busy !== null || (onDevice ? !appleReady : !current.keysEnabled)} onPress={() => void save()} style={styles.flex} />
          </View>
          {current.source === 'USER' && <Button label={usingApple ? t('Ngừng dùng Apple Intelligence') : t('Xoá API key')} icon="trash" variant="danger" loading={busy === 'delete'} disabled={busy !== null} onPress={confirmDelete} />}
        </Card>

        <Card>
          <Text style={styles.title}>{t('Nhận dạng chữ trong ảnh')}</Text>
          <View accessibilityRole="radiogroup" style={styles.chips}>
            {OCR_CHOICES.map((choice) => {
              const selected = choice.mode === ocrMode;
              return <Pressable
                key={choice.mode}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => chooseOcr(choice.mode)}
                style={[styles.chip, selected && { borderColor: colors.primary, backgroundColor: colors.background }]}
              >
                <Text style={[styles.chipText, selected && { color: colors.primary }]}>{t(choice.label)}</Text>
              </Pressable>;
            })}
          </View>
          <Text style={styles.hint}>{ocrMode === 'CLAUDE_CLI'
            ? t('Ảnh chụp được gửi lên máy chủ, Claude (model Haiku) đọc chữ rồi bỏ ảnh, không lưu lại. Đọc tốt hơn với chữ viết tay và công thức. Cần máy chủ đã mở gia sư AI cho bạn; nếu không dùng được, app tự đọc bằng Apple Vision.')
            : t('Chữ được đọc ngay trên iPhone, ảnh không rời máy và dùng được khi không có mạng.')}</Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  screen: { width: '100%', maxWidth: 860, alignSelf: 'center', flexGrow: 1, gap: 14, padding: 16 },
  title: { color: colors.text, fontSize: 18, fontWeight: '900' },
  body: { color: colors.text, fontSize: 16, lineHeight: 22 },
  hint: { color: colors.muted, lineHeight: 20 },
  error: { color: colors.danger, fontWeight: '700' },
  label: { color: colors.text, fontWeight: '800' },
  keyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  chipText: { color: colors.text, fontWeight: '700' },
  chipDisabled: { opacity: 0.5, borderStyle: 'dashed' },
  result: { gap: 6 },
  actions: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 }
});
