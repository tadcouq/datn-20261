import { requireOptionalNativeModule } from 'expo';
import { normalizeOcrResult, type OcrResult } from '../domain/capture-match';

interface VisionOcrNativeModule {
  recognizeText(uri: string): Promise<{ text: string; confidence: number | null }>;
}

// Present only in an iOS dev/production build (modules/vision-ocr); Expo Go,
// Android and web fall back to "no OCR" and the user picks the slide by hand.
const native = requireOptionalNativeModule<VisionOcrNativeModule>('VisionOcr');

export const isVisionOcrAvailable = native !== null;

export async function recognizeText(uri: string): Promise<OcrResult> {
  if (!native) return normalizeOcrResult(null);
  try {
    return normalizeOcrResult(await native.recognizeText(uri));
  } catch {
    return normalizeOcrResult(null);
  }
}
