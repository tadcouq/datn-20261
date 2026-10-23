export interface ReminderTime {
  hour: number;
  minute: number;
}

export function nextReminderDate(dueAt: Date, settings: ReminderTime, now: Date): Date {
  const base = dueAt > now ? dueAt : now;
  const candidate = new Date(base);
  candidate.setHours(settings.hour, settings.minute, 0, 0);
  if (candidate <= base) candidate.setDate(candidate.getDate() + 1);
  return candidate;
}

export function reminderWindow(dueAt: Date, settings: ReminderTime, now: Date, repeatDays: number): Date[] {
  if (!Number.isInteger(repeatDays) || repeatDays < 1 || repeatDays > 7) throw new Error('Invalid repeat days');
  // Anchor the cadence to the due date so reopening the app does not bring
  // a two-day retry forward to tomorrow on every refresh.
  const first = nextReminderDate(dueAt, settings, new Date(dueAt.getTime() - 1));
  while (first <= now) first.setDate(first.getDate() + repeatDays);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(first);
    date.setDate(date.getDate() + index * repeatDays);
    return date;
  });
}
