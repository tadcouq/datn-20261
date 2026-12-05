import { useCallback, useState } from 'react';
import { Switch } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { pickTutorRuntime } from '@/domain/tutor';
import { getAiRuntimes, setTutorPreference, type AiRuntimes } from '@/api/tutor';
import { ListRow } from '@/components/ui';
import { t } from '@/i18n/core';
import { Alert } from '@/platform/alert';
import { useAppTheme } from '@/theme/theme';

/**
 * Settings row that opts this user in or out of the AI tutor. Hidden unless the server offers it
 * (admin, or the host opened it for members).
 */
export function TutorSetting() {
  const { colors } = useAppTheme();
  const [runtime, setRuntime] = useState<NonNullable<AiRuntimes['tutor']> | null>(null);
  const [saving, setSaving] = useState(false);

  useFocusEffect(useCallback(() => {
    void getAiRuntimes().then((runtimes) => setRuntime(pickTutorRuntime<NonNullable<AiRuntimes['tutor']>>({ tutor: runtimes.tutor, claudeAgent: runtimes.claudeAgent as NonNullable<AiRuntimes['tutor']> | undefined }))).catch(() => setRuntime(null));
  }, []));

  if (!runtime) return null;

  async function toggle(enabled: boolean): Promise<void> {
    setSaving(true);
    try {
      const saved = await setTutorPreference(enabled);
      setRuntime((current) => current ? { ...current, optedIn: saved.optedIn } : current);
    } catch (cause) {
      Alert.alert(t('Không lưu được'), cause instanceof Error ? t(cause.message) : t('Vui lòng thử lại.'));
    } finally {
      setSaving(false);
    }
  }

  const state = runtime.status === 'ready' ? t('sẵn sàng') : t('chưa sẵn sàng');
  return <ListRow
    icon="sparkles"
    title={t('Gia sư AI')}
    subtitle={t('Do server cung cấp · {0}', { 0: state })}
    trailing={<Switch accessibilityLabel={t('Bật gia sư AI')} value={runtime.optedIn} disabled={saving} onValueChange={(value) => void toggle(value)} trackColor={{ true: colors.primary }} />}
  />;
}
