export interface SelectableCourse {
  id: string;
}

export interface SelectableWeek {
  id: string;
  startDate: string;
  endDate: string;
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
  const currentTime = now.getTime();
  const current = weeks.find((week) => {
    const startsAt = Date.parse(week.startDate);
    const endsAt = Date.parse(week.endDate);
    return startsAt <= currentTime && currentTime < endsAt;
  });
  if (current) return current.id;
  return [...weeks]
    .sort((left, right) => Date.parse(right.startDate) - Date.parse(left.startDate))[0]?.id ?? null;
}
