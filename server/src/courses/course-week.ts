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

export const DEFAULT_COURSE_TIME_ZONE = 'Asia/Ho_Chi_Minh';

function calendarDateUtc(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value);
  return Date.UTC(part('year'), part('month') - 1, part('day'));
}

/** Today's calendar date in `timeZone`, as the date-only value `parseDateOnly` returns. */
export function todayDateOnly(now = new Date(), timeZone = DEFAULT_COURSE_TIME_ZONE): Date {
  return new Date(calendarDateUtc(now, timeZone));
}

export function resolveCurrentWeekIndex(
  startDate: Date,
  totalWeeks: number,
  now = new Date(),
  timeZone = DEFAULT_COURSE_TIME_ZONE
): number {
  // Course dates are calendar dates; compare them with "today" in the
  // learner's time zone so the week flips at local midnight, not 07:00.
  const todayUtc = calendarDateUtc(now, timeZone);
  const startUtc = Date.UTC(
    startDate.getUTCFullYear(),
    startDate.getUTCMonth(),
    startDate.getUTCDate()
  );
  const calculated = Math.floor((todayUtc - startUtc) / (7 * DAY_MS)) + 1;
  return Math.min(totalWeeks, Math.max(1, calculated));
}
