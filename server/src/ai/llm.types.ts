export type AiProviderKind = 'ANTHROPIC' | 'OPENAI' | 'OPENAI_COMPATIBLE' | 'GEMINI' | 'DEEPSEEK';
export type LlmProviderKind = AiProviderKind | ServerRunProvider | 'FAKE';

/** Stored provider kind that runs on the server through the owner's `claude` CLI (tutor only). */
export type ServerRunProvider = 'CLAUDE_AGENT';

export function isServerRunProvider(provider: string | null | undefined): provider is ServerRunProvider {
  return provider === 'CLAUDE_AGENT';
}

/**
 * Stored provider kinds that never run on the server: the iPhone generates the drafts with
 * Apple Intelligence, either on the device or on Private Cloud Compute, and posts them back.
 */
export const CLIENT_RUN_PROVIDERS = {
  APPLE_ON_DEVICE: { runtime: 'ON_DEVICE', model: 'apple-on-device', promptVersion: 'cards-v1-device' },
  APPLE_PCC: { runtime: 'PCC', model: 'apple-pcc', promptVersion: 'cards-v1-pcc' }
} as const;
export type ClientRunProvider = keyof typeof CLIENT_RUN_PROVIDERS;
export type ClientRuntime = typeof CLIENT_RUN_PROVIDERS[ClientRunProvider]['runtime'];
export const CLIENT_RUNTIMES = ['ON_DEVICE', 'PCC'] as const satisfies readonly ClientRuntime[];

export function isClientRunProvider(provider: string | null | undefined): provider is ClientRunProvider {
  return provider === 'APPLE_ON_DEVICE' || provider === 'APPLE_PCC';
}

export function clientRunProviderFor(runtime: ClientRuntime): ClientRunProvider {
  return runtime === 'PCC' ? 'APPLE_PCC' : 'APPLE_ON_DEVICE';
}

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
