import { getSetting, setSetting } from '../db/settings.repository';

export type OcrMode = 'APPLE_VISION' | 'CLAUDE_CLI';

export async function getOcrMode(): Promise<OcrMode> {
  return (await getSetting('ocrMode')) === 'CLAUDE_CLI' ? 'CLAUDE_CLI' : 'APPLE_VISION';
}

export async function saveOcrMode(mode: OcrMode): Promise<void> {
  await setSetting('ocrMode', mode);
}
