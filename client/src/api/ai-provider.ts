import type { AiProviderKind } from '../domain/ai-provider';
import { apiRequest } from './http';

export interface AiProviderConfig {
  source: 'USER' | 'SYSTEM' | 'NONE';
  /** FAKE only appears for the development system provider. */
  provider: AiProviderKind | 'FAKE' | null;
  model: string | null;
  baseUrl: string | null;
  /** null for APPLE_ON_DEVICE, which stores no key. */
  keyLast4: string | null;
  updatedAt: string | null;
  keysEnabled: boolean;
  /** The server has its own provider; missing on servers older than Đợt 18. */
  systemAvailable?: boolean;
}

export interface AiProviderDraft {
  provider: AiProviderKind;
  /** Omitted for APPLE_ON_DEVICE. */
  model?: string;
  /** Omitted keeps the stored key (same provider only). */
  apiKey?: string;
  baseUrl?: string | null;
}

export interface AiProviderTestResult {
  ok: boolean;
  provider: string;
  model: string;
  latencyMs: number;
  cardCount: number;
  errorCode: string | null;
  message: string | null;
}

export function getAiProvider(): Promise<AiProviderConfig> {
  return apiRequest('/me/ai-provider');
}

export function saveAiProvider(draft: AiProviderDraft): Promise<AiProviderConfig> {
  return apiRequest('/me/ai-provider', { method: 'PUT', body: JSON.stringify(draft) });
}

export function deleteAiProvider(): Promise<void> {
  return apiRequest('/me/ai-provider', { method: 'DELETE' });
}

/** Without a draft the server tests the configuration currently in effect. */
export function testAiProvider(draft?: AiProviderDraft): Promise<AiProviderTestResult> {
  return apiRequest('/me/ai-provider/test', { method: 'POST', body: JSON.stringify(draft ?? {}) });
}
