import { t } from '../i18n/core';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { getDatabase } from '../db/database';
import { getSetting, setSetting } from '../db/settings.repository';
import { reminderWindow } from '../domain/reminder';

const REMINDER_ID_KEY = 'reviewReminderNotificationId';

export const supportsReviewNotifications = Platform.OS !== 'web';

if (supportsReviewNotifications) Notifications.setNotificationHandler({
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
  repeatDays?: number;
}

export async function getReminderSettings(): Promise<ReminderSettings> {
  const [enabled, hour, minute, repeatDays] = await Promise.all([
    getSetting('reviewReminderEnabled'),
    getSetting('reviewReminderHour'),
    getSetting('reviewReminderMinute'),
    getSetting('reviewReminderRepeatDays')
  ]);
  return {
    enabled: enabled === 'true',
    hour: clamp(Number(hour ?? 20), 0, 23),
    minute: clamp(Number(minute ?? 0), 0, 59),
    repeatDays: clamp(Number(repeatDays ?? 1), 1, 7)
  };
}

export async function saveReminderSettings(settings: ReminderSettings): Promise<void> {
  await Promise.all([
    setSetting('reviewReminderEnabled', String(settings.enabled)),
    setSetting('reviewReminderHour', String(clamp(settings.hour, 0, 23))),
    setSetting('reviewReminderMinute', String(clamp(settings.minute, 0, 59))),
    setSetting('reviewReminderRepeatDays', String(clamp(settings.repeatDays ?? 1, 1, 7)))
  ]);
}

export async function getReminderPermissionGranted(): Promise<boolean> {
  return supportsReviewNotifications && hasReminderPermission(await Notifications.getPermissionsAsync());
}

export function hasReminderPermission(permission: Notifications.NotificationPermissionsStatus): boolean {
  return permission.granted || permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}

async function ensureReminderChannel(): Promise<void> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('review-reminders', {
      name: t('Nhắc ôn tập'), importance: Notifications.AndroidImportance.DEFAULT
    });
  }
}

export async function requestReminderPermission(): Promise<boolean> {
  if (!supportsReviewNotifications) return false;
  await ensureReminderChannel();
  const current = await Notifications.getPermissionsAsync();
  if (hasReminderPermission(current)) return true;
  if (!current.canAskAgain) return false;
  const requested = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: false } });
  return hasReminderPermission(requested);
}

let refreshQueue: Promise<Date | null> = Promise.resolve(null);
export function refreshReviewReminder(): Promise<Date | null> {
  if (!supportsReviewNotifications) return Promise.resolve(null);
  const pending = refreshQueue.catch(() => null).then(scheduleReviewReminders);
  refreshQueue = pending;
  return pending;
}

async function scheduleReviewReminders(): Promise<Date | null> {
  const settings = await getReminderSettings();
  await cancelCurrentReminder();
  if (!settings.enabled) return null;

  const permission = await Notifications.getPermissionsAsync();
  if (!hasReminderPermission(permission)) return null;
  await ensureReminderChannel();

  const database = await getDatabase();
  // Earliest of Photo v1 and accepted Card schedules (ISO strings compare chronologically).
  const row = await database.getFirstAsync<{ next_review_at: string }>(
    `SELECT next_review_at FROM (
       SELECT next_review_at FROM photos WHERE deleted_at IS NULL
       UNION ALL SELECT next_review_at FROM card_cache
     ) ORDER BY next_review_at ASC LIMIT 1`
  );
  if (!row) return null;

  const dates = reminderWindow(new Date(row.next_review_at), settings, new Date(), settings.repeatDays ?? 1);
  // A bounded rolling window also works while the app stays closed.
  try {
    for (const date of dates) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: t('Đến giờ ôn lại bài'),
          body: t('Bạn có thẻ hoặc ảnh bài giảng đang đến hạn. Một phiên ngắn là đủ.'),
          data: { route: '/(tabs)/review', studySnapReview: true }
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date,
          channelId: Platform.OS === 'android' ? 'review-reminders' : undefined
        }
      });
    }
  } catch (error) {
    await cancelCurrentReminder();
    throw error;
  }
  return dates[0]!;
}

async function cancelCurrentReminder(): Promise<void> {
  const legacyId = await getSetting(REMINDER_ID_KEY);
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const notification of scheduled) {
    if (notification.identifier === legacyId || notification.content.data?.studySnapReview === true) {
      await Notifications.cancelScheduledNotificationAsync(notification.identifier);
    }
  }
  await setSetting(REMINDER_ID_KEY, '');
}

function clamp(value: number, minimum: number, maximum: number): number {
  if (!Number.isFinite(value)) return minimum;
  return Math.max(minimum, Math.min(maximum, Math.trunc(value)));
}
