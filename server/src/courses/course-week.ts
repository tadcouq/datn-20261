const DAY_MS = 86_400_000;

export interface WeekRange {
  index: number;
  title: string;
  startDate: Date;
  endDate: Date;
}

export function parseDateOnly(value: string): Date {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new Error('Invalid date-only value');
  }
  return parsed;
}

export function buildWeekRanges(startDate: Date, totalWeeks: number): WeekRange[] {
  return Array.from({ length: totalWeeks }, (_, offset) => {
    const weekStart = new Date(startDate.getTime() + offset * 7 * DAY_MS);
    return {
      index: offset + 1,
      title: `Tuần ${offset + 1}`,
      startDate: weekStart,
      endDate: new Date(weekStart.getTime() + 6 * DAY_MS)
    };
  });
}

export function resolveCurrentWeekIndex(
  startDate: Date,
  totalWeeks: number,
  now = new Date()
): number {
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const startUtc = Date.UTC(
    startDate.getUTCFullYear(),
    startDate.getUTCMonth(),
    startDate.getUTCDate()
  );
  const calculated = Math.floor((todayUtc - startUtc) / (7 * DAY_MS)) + 1;
  return Math.min(totalWeeks, Math.max(1, calculated));
}
