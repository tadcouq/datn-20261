export interface SelectableCourse {
  id: string;
}

/** A week has dates; a chapter has none and is chosen by order. */
export interface SelectableWeek {
  id: string;
  startDate: string | null;
  endDate: string | null;
}

export function chooseCourseId(
  courses: readonly SelectableCourse[],
  requestedId?: string | null
): string | null {
  if (requestedId && courses.some((course) => course.id === requestedId)) return requestedId;
  return courses[0]?.id ?? null;
}

export function chooseWeekId(
  weeks: readonly SelectableWeek[],
  requestedId?: string | null,
  now = new Date()
): string | null {
  if (requestedId && weeks.some((week) => week.id === requestedId)) return requestedId;
  const dated = weeks.filter((week) => week.startDate && week.endDate);
  if (!dated.length) return weeks[0]?.id ?? null;
  const currentTime = now.getTime();
  const current = dated.find((week) => Date.parse(week.startDate!) <= currentTime && currentTime < Date.parse(week.endDate!));
  if (current) return current.id;
  return [...dated].sort((left, right) => Date.parse(right.startDate!) - Date.parse(left.startDate!))[0]?.id ?? null;
}
