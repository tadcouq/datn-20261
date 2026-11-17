import type { OcrResult } from '@/domain/capture-match';
import type { OcrMode } from '@/settings/ocr-mode';

/**
 * Reads a capture with the OCR the user chose. Server OCR that fails (offline, not opened to
 * this member, CLI not ready) falls back to Apple Vision so the capture is never lost.
 */
export async function readCaptureText(mode: OcrMode, read: {
  server: () => Promise<{ text: string }>;
  vision: () => Promise<OcrResult>;
}): Promise<{ ocr: OcrResult; serverFailed: boolean }> {
  if (mode === 'CLAUDE_CLI') {
    try {
      const text = (await read.server()).text.trim().slice(0, 20_000);
      return { ocr: { text, confidence: null, source: text ? 'CLAUDE_CLI' : 'NONE' }, serverFailed: false };
    } catch {
      return { ocr: await read.vision(), serverFailed: true };
    }
  }
  return { ocr: await read.vision(), serverFailed: false };
}
