import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { getDatabase } from '../db/database';
import { getSetting, setSetting } from '../db/settings.repository';
import { nextReminderDate } from '../domain/reminder';

const REMINDER_ID_KEY = 'reviewReminderNotificationId';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false
  })
});

export interface ReminderSettings {
  enabled: boolean;
  hour: number;
  minute: number;
}

export async function getReminderSettings(): Promise<ReminderSettings> {
  const [enabled, hour, minute] = await Promise.all([
    getSetting('reviewReminderEnabled'),
    getSetting('reviewReminderHour'),
    getSetting('reviewReminderMinute')
  ]);
  return {
    enabled: enabled === 'true',
    hour: clamp(Number(hour ?? 20), 0, 23),
    minute: clamp(Number(minute ?? 0), 0, 59)
  };
}

export async function saveReminderSettings(settings: ReminderSettings): Promise<void> {
  await Promise.all([
    setSetting('reviewReminderEnabled', String(settings.enabled)),
    setSetting('reviewReminderHour', String(clamp(settings.hour, 0, 23))),
    setSetting('reviewReminderMinute', String(clamp(settings.minute, 0, 59)))
  ]);
}

export async function requestReminderPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export async function refreshReviewReminder(): Promise<Date | null> {
  const settings = await getReminderSettings();
  await cancelCurrentReminder();
  if (!settings.enabled) return null;

  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return null;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('review-reminders', {
      name: 'Nhắc ôn tập',
      importance: Notifications.AndroidImportance.DEFAULT
    });
  }

  const database = await getDatabase();
  const row = await database.getFirstAsync<{ next_review_at: string }>(
    `SELECT next_review_at FROM photos
     WHERE deleted_at IS NULL
     ORDER BY next_review_at ASC LIMIT 1`
  );
  if (!row) return null;

  const fireAt = nextReminderDate(new Date(row.next_review_at), settings, new Date());
  const identifier = await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Đến giờ ôn lại bài',
      body: 'Bạn có ảnh bài giảng đang đến hạn. Một phiên ngắn là đủ.',
      data: { route: '/(tabs)/review' }
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: fireAt,
      channelId: Platform.OS === 'android' ? 'review-reminders' : undefined
    }
  });
  await setSetting(REMINDER_ID_KEY, identifier);
  return fireAt;
}

async function cancelCurrentReminder(): Promise<void> {
  const identifier = await getSetting(REMINDER_ID_KEY);
  if (!identifier) return;
  await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => undefined);
  await setSetting(REMINDER_ID_KEY, '');
}

function clamp(value: number, minimum: number, maximum: number): number {
  if (!Number.isFinite(value)) return minimum;
  return Math.max(minimum, Math.min(maximum, Math.trunc(value)));
}
