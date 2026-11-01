import { requireOptionalNativeModule } from 'expo';
import type { DeviceAiAvailability, DeviceCard, DeviceUnavailableReason } from '../domain/device-cards';

interface AppleLlmNativeModule {
  availability(): Promise<{ available: boolean; reason: string | null; supportsVietnamese: boolean }>;
  generateCards(instructions: string, prompt: string, maxCards: number): Promise<{ cards: DeviceCard[] }>;
}

// Present only in an iOS build (modules/apple-llm); Expo Go, Android and web report "notIos".
const native = requireOptionalNativeModule<AppleLlmNativeModule>('AppleLlm');

const KNOWN: readonly string[] = ['osTooOld', 'deviceNotEligible', 'appleIntelligenceNotEnabled', 'modelNotReady'];

export async function appleAiAvailability(): Promise<DeviceAiAvailability> {
  if (!native) return { available: false, reason: 'notIos', supportsVietnamese: false };
  try {
    const result = await native.availability();
    const reason = result.available ? null : (KNOWN.includes(result.reason ?? '') ? result.reason : 'unknown') as DeviceUnavailableReason;
    return { available: result.available, reason, supportsVietnamese: result.supportsVietnamese };
  } catch {
    return { available: false, reason: 'unknown', supportsVietnamese: false };
  }
}

/** Rejects with an Error whose `code` is one of the APPLE_AI_* codes. */
export async function generateDeviceCards(instructions: string, prompt: string, maxCards: number): Promise<DeviceCard[]> {
  if (!native) throw Object.assign(new Error('Apple Intelligence is not available'), { code: 'APPLE_AI_UNAVAILABLE' });
  return (await native.generateCards(instructions, prompt, maxCards)).cards;
}
