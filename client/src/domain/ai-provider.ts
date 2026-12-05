import type { AppleRuntime } from './device-cards';

export type RemoteProviderKind = 'ANTHROPIC' | 'OPENAI' | 'OPENAI_COMPATIBLE' | 'GEMINI' | 'DEEPSEEK';
/**
 * The Apple choices are run by the iPhone and need no key or model. APPLE_ON_DEVICE keeps the
 * text on the iPhone; APPLE_PCC sends it to Apple's Private Cloud Compute (iOS 27+).
 */
export type AppleProviderKind = 'APPLE_ON_DEVICE' | 'APPLE_PCC';
export type AiProviderKind = RemoteProviderKind | AppleProviderKind;
export const APPLE_ON_DEVICE = 'APPLE_ON_DEVICE' as const;
export const APPLE_ON_DEVICE_LABEL = 'Apple Intelligence (trên máy)';
export const APPLE_PCC = 'APPLE_PCC' as const;
export const APPLE_PCC_LABEL = 'Apple Intelligence (Private Cloud)';

/** Where Apple Intelligence runs for this provider; null for providers called by the server. */
export function appleRuntime(provider: string | null | undefined): AppleRuntime | null {
  if (provider === APPLE_ON_DEVICE) return 'ON_DEVICE';
  if (provider === APPLE_PCC) return 'PCC';
  return null;
}

export interface AiProviderOption {
  kind: RemoteProviderKind;
  label: string;
  /** Prefilled when the user switches to this provider; empty means "type it yourself". */
  defaultModel: string;
  needsBaseUrl: boolean;
  /** Where the user creates an API key; null for self-hosted endpoints. */
  keyUrl: string | null;
}

export const AI_PROVIDER_OPTIONS: readonly AiProviderOption[] = [
  { kind: 'ANTHROPIC', label: 'Claude (Anthropic)', defaultModel: 'claude-opus-5-5', needsBaseUrl: false, keyUrl: 'https://console.anthropic.com/settings/keys' },
  { kind: 'OPENAI', label: 'OpenAI', defaultModel: '', needsBaseUrl: false, keyUrl: 'https://platform.openai.com/api-keys' },
  { kind: 'GEMINI', label: 'Google Gemini', defaultModel: '', needsBaseUrl: false, keyUrl: 'https://aistudio.google.com/apikey' },
  { kind: 'DEEPSEEK', label: 'DeepSeek', defaultModel: 'deepseek-flash', needsBaseUrl: false, keyUrl: 'https://platform.deepseek.com/api_keys' },
  { kind: 'OPENAI_COMPATIBLE', label: 'OpenAI-compatible', defaultModel: '', needsBaseUrl: true, keyUrl: null }
];

/** null for the Apple choices, which have no model, key or base URL. */
export function providerOption(kind: AiProviderKind): AiProviderOption | null {
  return AI_PROVIDER_OPTIONS.find((option) => option.kind === kind) ?? null;
}

export function providerLabel(provider: string | null): string {
  if (provider === 'FAKE') return 'Giả lập (dev)';
  if (provider === APPLE_ON_DEVICE) return APPLE_ON_DEVICE_LABEL;
  if (provider === APPLE_PCC) return APPLE_PCC_LABEL;
  return AI_PROVIDER_OPTIONS.find((option) => option.kind === provider)?.label ?? provider ?? '';
}

export interface ActiveProviderInfo { source: 'USER' | 'SYSTEM' | 'NONE'; provider: string | null; model: string | null }

/** One-line label of who will generate the next cards; null when nothing is configured. */
export function describeActiveProvider(config: ActiveProviderInfo | null): { name: string; model: string; source: 'USER' | 'SYSTEM'; onDevice: boolean } | null {
  if (!config || config.source === 'NONE' || !config.provider) return null;
  // onDevice: the iPhone runs the generation (on the device or on Private Cloud Compute), not the server.
  const runtime = appleRuntime(config.provider);
  if (runtime) return { name: 'Apple Intelligence', model: runtime === 'PCC' ? 'Private Cloud' : 'trên máy', source: config.source, onDevice: true };
  return { name: providerLabel(config.provider), model: config.model ?? '', source: config.source, onDevice: false };
}

export interface AiProviderForm {
  provider: AiProviderKind;
  model: string;
  apiKey: string;
  baseUrl: string;
}

/** What the server currently stores for the user, if anything. */
export interface StoredProvider {
  provider: string | null;
  source: 'USER' | 'SYSTEM' | 'NONE';
}

export type DraftResult =
  | { ok: true; draft: { provider: AiProviderKind; model?: string; apiKey?: string; baseUrl?: string | null } }
  | { ok: false; field: 'model' | 'apiKey' | 'baseUrl'; message: string };

/** The stored key can be reused only while the provider stays the same. */
export function canReuseStoredKey(form: Pick<AiProviderForm, 'provider'>, stored: StoredProvider): boolean {
  return stored.source === 'USER' && stored.provider === form.provider;
}

/** Client-side checks mirroring the server DTO; the server still validates URLs (SSRF guard). */
export function buildAiProviderDraft(form: AiProviderForm, stored: StoredProvider): DraftResult {
  const option = providerOption(form.provider);
  if (!option) return { ok: true, draft: { provider: form.provider } };
  const model = form.model.trim();
  const apiKey = form.apiKey.trim();
  const baseUrl = form.baseUrl.trim();
  if (!model) return { ok: false, field: 'model', message: 'Nhập tên model.' };
  if (model.length > 100) return { ok: false, field: 'model', message: 'Tên model quá dài.' };
  if (!apiKey && !canReuseStoredKey(form, stored)) {
    return { ok: false, field: 'apiKey', message: 'Cần nhập API key cho provider này.' };
  }
  if (apiKey && (apiKey.length < 8 || apiKey.length > 400)) {
    return { ok: false, field: 'apiKey', message: 'API key phải dài từ 8 đến 400 ký tự.' };
  }
  if (option.needsBaseUrl) {
    if (!/^https:\/\/[^\s/]+/i.test(baseUrl)) {
      return { ok: false, field: 'baseUrl', message: 'Base URL phải bắt đầu bằng https://.' };
    }
    if (baseUrl.length > 300) return { ok: false, field: 'baseUrl', message: 'Base URL quá dài.' };
  }
  return {
    ok: true,
    draft: {
      provider: form.provider,
      model,
      ...(apiKey ? { apiKey } : {}),
      ...(option.needsBaseUrl ? { baseUrl } : {})
    }
  };
}

const ERROR_MESSAGES: Record<string, string> = {
  AI_PROVIDER_NOT_CONFIGURED: 'Chưa cấu hình AI provider. Vào Cài đặt → AI provider để nhập API key.',
  AI_PROVIDER_AUTH_FAILED: 'API key bị từ chối. Kiểm tra lại key trong Cài đặt → AI provider.',
  AI_PROVIDER_RATE_LIMITED: 'Provider đang giới hạn tần suất hoặc hết quota. Thử lại sau.',
  AI_PROVIDER_UNAVAILABLE: 'Không kết nối được tới provider hoặc phản hồi quá chậm. Thử lại sau.',
  AI_PROVIDER_BAD_REQUEST: 'Provider từ chối yêu cầu. Kiểm tra tên model.',
  AI_MODEL_NOT_FOUND: 'Không tìm thấy model. Kiểm tra tên model hoặc base URL.',
  AI_PROVIDER_REFUSED: 'AI từ chối tạo thẻ cho nội dung này.',
  AI_OUTPUT_TRUNCATED: 'Câu trả lời của AI bị cắt ngang. Thử tạo lại.',
  AI_OUTPUT_INVALID: 'AI trả về kết quả không đúng định dạng. Thử tạo lại.',
  AI_BASE_URL_UNSAFE: 'Base URL không được phép (phải là HTTPS tới máy chủ công khai).',
  AI_KEY_UNREADABLE: 'Không đọc được API key đã lưu. Nhập lại key trong Cài đặt.',
  AI_KEY_REQUIRED: 'Cần nhập API key cho provider này.',
  AI_KEYS_DISABLED: 'Máy chủ chưa bật lưu API key.',
  CARD_SOURCE_EMPTY: 'Ảnh chụp không có nội dung để tạo thẻ.',
  CARD_CAPTURE_NOT_CONFIRMED: 'Hãy xác nhận slide trước khi tạo thẻ.',
  CARD_ENQUEUE_FAILED: 'Máy chủ chưa xếp hàng được yêu cầu. Thử lại.',
  CARD_WORKER_STALLED: 'Tác vụ tạo thẻ bị gián đoạn. Thử lại.',
  CARD_GENERATION_STALE: 'Yêu cầu tạo thẻ này đã được thay bằng yêu cầu mới.',
  AI_PROVIDER_ON_DEVICE: 'Apple Intelligence chạy trên iPhone nên máy chủ không kiểm tra được.',
  APPLE_AI_UNAVAILABLE: 'Apple Intelligence không khả dụng trên máy này. Bật Apple Intelligence hoặc chọn provider khác.',
  APPLE_AI_UNSUPPORTED_LANGUAGE: 'Apple Intelligence chưa hỗ trợ ngôn ngữ của slide này (tiếng Việt cần iOS 26.1).',
  APPLE_AI_CONTEXT_EXCEEDED: 'Nội dung slide quá dài cho Apple Intelligence. Thử provider khác.',
  APPLE_AI_GUARDRAIL: 'Apple Intelligence từ chối tạo thẻ cho nội dung này.',
  APPLE_AI_FAILED: 'Apple Intelligence không tạo được thẻ. Thử lại.',
  APPLE_PCC_QUOTA: 'Đã dùng hết hạn mức Apple Intelligence (Private Cloud) hôm nay. Thử lại sau hoặc chọn chạy trên máy.',
  APPLE_PCC_UNAVAILABLE: 'Không kết nối được Private Cloud Compute của Apple. Kiểm tra mạng rồi thử lại.'
};

/** Vietnamese source string (to pass through t()) for a generation or provider error code. */
export function aiErrorMessage(code: string | null | undefined): string {
  return (code && ERROR_MESSAGES[code]) || 'Không tạo được thẻ. Thử lại sau.';
}

/** Errors the user fixes in Settings rather than by retrying. */
export function isProviderSetupError(code: string | null | undefined): boolean {
  return code === 'AI_PROVIDER_NOT_CONFIGURED' || code === 'AI_PROVIDER_AUTH_FAILED'
    || code === 'AI_KEY_UNREADABLE' || code === 'AI_PROVIDER_BAD_REQUEST' || code === 'AI_MODEL_NOT_FOUND'
    || code === 'AI_BASE_URL_UNSAFE' || code === 'APPLE_AI_UNAVAILABLE';
}
