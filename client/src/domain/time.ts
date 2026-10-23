/** Review intervals are elapsed 24-hour days, independent of display timezone/DST. */
export function addReviewDays(now: Date, days: number): Date {
  const due = new Date(now);
  due.setUTCDate(due.getUTCDate() + days);
  return due;
}
export function deviceTimezone(now = new Date()): string {
  const offset = -now.getTimezoneOffset();
  return `${Intl.DateTimeFormat().resolvedOptions().timeZone} (UTC${offset >= 0 ? '+' : '-'}${String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0')}:${String(Math.abs(offset) % 60).padStart(2, '0')})`;
}
export function clockOffset(timestamp: string, sentAt: number, receivedAt: number): number {
  if (!/Z$|[+-]\d{2}:\d{2}$/.test(timestamp) || !Number.isFinite(Date.parse(timestamp))) throw new Error('Server không trả thời gian có múi giờ hợp lệ.');
  return Date.parse(timestamp) - (sentAt + receivedAt) / 2;
}
