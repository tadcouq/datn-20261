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
