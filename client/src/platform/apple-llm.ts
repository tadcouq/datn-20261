import { requireOptionalNativeModule } from 'expo';
import type { AppleRuntime, DeviceAiAvailability, DeviceCard, DeviceUnavailableReason } from '../domain/device-cards';

type NativeRuntime = 'onDevice' | 'pcc';

interface AppleLlmNativeModule {
  availability(runtime: NativeRuntime): Promise<{ available: boolean; reason: string | null; supportsVietnamese: boolean }>;
  generateCards(runtime: NativeRuntime, instructions: string, prompt: string, maxCards: number): Promise<{ cards: DeviceCard[] }>;
}

// Present only in an iOS build (modules/apple-llm); Expo Go, Android and web report "notIos".
const native = requireOptionalNativeModule<AppleLlmNativeModule>('AppleLlm');

const KNOWN: readonly string[] = ['osTooOld', 'deviceNotEligible', 'appleIntelligenceNotEnabled', 'modelNotReady', 'systemNotReady'];

const nativeRuntime = (runtime: AppleRuntime): NativeRuntime => (runtime === 'PCC' ? 'pcc' : 'onDevice');

export async function appleAiAvailability(runtime: AppleRuntime = 'ON_DEVICE'): Promise<DeviceAiAvailability> {
  if (!native) return { available: false, reason: 'notIos', supportsVietnamese: false };
  try {
    const result = await native.availability(nativeRuntime(runtime));
    const reason = result.available ? null : (KNOWN.includes(result.reason ?? '') ? result.reason : 'unknown') as DeviceUnavailableReason;
    return { available: result.available, reason, supportsVietnamese: result.supportsVietnamese };
  } catch {
    return { available: false, reason: 'unknown', supportsVietnamese: false };
  }
}

/** Rejects with an Error whose `code` is one of the APPLE_AI_* / APPLE_PCC_* codes. */
export async function generateDeviceCards(
  runtime: AppleRuntime,
  instructions: string,
  prompt: string,
  maxCards: number
): Promise<DeviceCard[]> {
  if (!native) throw Object.assign(new Error('Apple Intelligence is not available'), { code: 'APPLE_AI_UNAVAILABLE' });
  return (await native.generateCards(nativeRuntime(runtime), instructions, prompt, maxCards)).cards;
}
