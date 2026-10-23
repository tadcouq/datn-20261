import { getSetting, setSetting } from '../db/settings.repository';
import { getDatabase } from '../db/database';
import { clearSession } from '../auth/session';
import { normalizeApiUrl } from './connection';
import { withServerSwitch } from './server-runtime';

export const DEFAULT_API_URL = normalizeApiUrl(process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3000/v1');
export interface DeveloperSettings { enabled: boolean; apiUrl: string }
export async function getDeveloperSettings(): Promise<DeveloperSettings> {
  const value = await getSetting('developerSettings');
  if (value) {
    try {
      const parsed = JSON.parse(value);
      return { enabled: parsed.enabled === true, apiUrl: normalizeApiUrl(parsed.apiUrl) };
    } catch { /* Invalid saved settings fall back to the build default. */ }
  }
  return { enabled: false, apiUrl: DEFAULT_API_URL };
}
export async function getApiBaseUrl(): Promise<string> {
  const settings = await getDeveloperSettings();
  return settings.enabled ? settings.apiUrl : DEFAULT_API_URL;
}
export async function saveDeveloperSettings(settings: DeveloperSettings): Promise<boolean> {
  const next = { enabled: settings.enabled, apiUrl: normalizeApiUrl(settings.apiUrl) };
  return withServerSwitch(async () => {
    const changed = await getApiBaseUrl() !== (next.enabled ? next.apiUrl : DEFAULT_API_URL);
    if (changed) {
      // The UI explicitly confirms losing pending sync and local remote-share links.
      await clearSession();
      const db = await getDatabase();
      await db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM upload_jobs');
        await db.runAsync('DELETE FROM remote_delete_jobs');
        await db.runAsync('DELETE FROM shared_copies');
        await setSetting('developerSettings', JSON.stringify(next));
      });
    } else await setSetting('developerSettings', JSON.stringify(next));
    return changed;
  });
}
