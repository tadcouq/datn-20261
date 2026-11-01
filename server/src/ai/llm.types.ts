export type AiProviderKind = 'ANTHROPIC' | 'OPENAI' | 'OPENAI_COMPATIBLE' | 'GEMINI';
export type LlmProviderKind = AiProviderKind | 'FAKE';
/** Stored provider kind that never runs on the server: the iPhone generates drafts with Apple's on-device model. */
export const ON_DEVICE_PROVIDER = 'APPLE_ON_DEVICE' as const;
export const ON_DEVICE_MODEL = 'apple-on-device';

export interface LlmConfig {
  provider: LlmProviderKind;
  model: string;
  apiKey: string;
  baseUrl?: string | null;
}

export interface LlmRequest {
  system: string;
  user: string;
  /** JSON Schema the reply must follow; every object has additionalProperties: false. */
  schema: Record<string, unknown>;
  schemaName: string;
  maxOutputTokens: number;
}

export interface LlmUsage {
  inputTokens: number | null;
  outputTokens: number | null;
}

export interface LlmResult {
  text: string;
  usage: LlmUsage;
}

export interface LlmPort {
  complete(request: LlmRequest): Promise<LlmResult>;
}

export type LlmErrorCode =
  | 'AI_PROVIDER_AUTH_FAILED'
  | 'AI_MODEL_NOT_FOUND'
  | 'AI_PROVIDER_BAD_REQUEST'
  | 'AI_PROVIDER_RATE_LIMITED'
  | 'AI_PROVIDER_UNAVAILABLE'
  | 'AI_PROVIDER_REFUSED'
  | 'AI_OUTPUT_TRUNCATED'
  | 'AI_OUTPUT_INVALID'
  | 'AI_BASE_URL_UNSAFE';

const RETRYABLE: ReadonlySet<LlmErrorCode> = new Set([
  'AI_PROVIDER_RATE_LIMITED',
  'AI_PROVIDER_UNAVAILABLE',
  'AI_OUTPUT_INVALID'
]);

/** Provider failure with a stable code. Messages never contain the API key. */
export class LlmError extends Error {
  constructor(readonly code: LlmErrorCode, message: string) {
    super(message);
  }

  get retryable(): boolean {
    return RETRYABLE.has(this.code);
  }
}
