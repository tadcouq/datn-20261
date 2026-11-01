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
  aiErrorMessage,
  buildAiProviderDraft,
  canReuseStoredKey,
  providerLabel,
  providerOption,
  type AiProviderForm,
  type AiProviderKind
} from '@/domain/ai-provider';
import { unavailableReasonMessage, type DeviceAiAvailability } from '@/domain/device-cards';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { appleAiAvailability } from '@/platform/apple-llm';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

const isKind = (value: string | null): value is AiProviderKind =>
  value === APPLE_ON_DEVICE || AI_PROVIDER_OPTIONS.some((option) => option.kind === value);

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
  const [apple, setApple] = useState<DeviceAiAvailability | null>(null);

  useEffect(() => {
    void appleAiAvailability().then(setApple);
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
  const onDevice = option === null;
  const appleReady = apple?.available === true;
  const usingApple = current.source === 'USER' && current.provider === APPLE_ON_DEVICE;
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
              <StatusBadge tone="success" label={t('Chạy trên iPhone')} />
              <Text style={styles.body}>{t(APPLE_ON_DEVICE_LABEL)}</Text>
              {apple && !apple.available && <Text style={styles.error}>{t(unavailableReasonMessage(apple.reason))}</Text>}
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
            {(() => {
              const selected = onDevice;
              // Selectable when supported, or when already stored so the user can still see it.
              const enabled = appleReady || usingApple;
              return <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: !enabled }}
                accessibilityHint={enabled ? undefined : t(unavailableReasonMessage(apple?.reason ?? null))}
                disabled={!enabled}
                onPress={() => chooseProvider(APPLE_ON_DEVICE)}
                style={[styles.chip, selected && { borderColor: colors.primary, backgroundColor: colors.background }, !enabled && styles.chipDisabled]}
              >
                <Text style={[styles.chipText, selected && { color: colors.primary }, !enabled && { color: colors.muted }]}>{t(APPLE_ON_DEVICE_LABEL)}</Text>
              </Pressable>;
            })()}
          </View>
          {apple && !apple.available && !usingApple && <Text style={styles.hint}>{t(unavailableReasonMessage(apple.reason))}</Text>}

          {onDevice ? <>
            <Text style={styles.hint}>{t('Không cần API key, miễn phí. Chữ trên slide và ảnh chụp không rời iPhone; máy chủ chỉ nhận thẻ đã tạo. Model trên máy nhỏ hơn nên thẻ có thể kém chính xác hơn — hãy duyệt kỹ.')}</Text>
            {apple?.available && !apple.supportsVietnamese && <Text style={styles.error}>{t('Apple Intelligence trên máy này chưa hỗ trợ tiếng Việt (cần iOS 26.1). Slide tiếng Việt có thể không tạo được thẻ.')}</Text>}
            {apple && !apple.available && <Text style={styles.error}>{t(unavailableReasonMessage(apple.reason))}</Text>}
          </> : <>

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
