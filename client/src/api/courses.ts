import { apiRequest } from './http';

/** Chosen when the course is created and never changed. TUTOR_FREE and PHOTO_NOTES have one hidden week. */
export type CourseMode = 'TUTOR_FREE' | 'PHOTO_NOTES' | 'FULL';
/** How a FULL course groups its material; it can be switched later. */
export type CourseOrganization = 'WEEK' | 'CHAPTER';

/** A week (dated) or a chapter (no dates). */
export interface CourseWeek {
  id: string;
  index: number;
  title: string;
  startDate: string | null;
  endDate: string | null;
}

export interface CourseSummary {
  id: string;
  title: string;
  code: string | null;
  startDate: string;
  totalWeeks: number;
  mode: CourseMode;
  /** Older servers do not send it; their courses are organised by weeks. */
  organization?: CourseOrganization;
  /** Readable by every other member of the server (FULL and PHOTO_NOTES only). */
  sharedWithServer: boolean;
  /** YYYY-MM-DD; servers before Đợt 15 do not send it. */
  examDate?: string | null;
  currentWeekId: string | null;
  /** Null for a course organised by chapters. */
  currentWeekIndex: number | null;
  weeks: CourseWeek[];
  createdAt: string;
  updatedAt: string;
}

export type CourseDetail = CourseSummary;

export function listCourses(): Promise<CourseSummary[]> {
  return apiRequest('/courses');
}

export function createCourse(input: { title: string; code?: string; mode: CourseMode; organization?: CourseOrganization; startDate: string; totalWeeks: number }): Promise<CourseDetail> {
  const full = input.mode === 'FULL';
  const chapters = full && input.organization === 'CHAPTER';
  return apiRequest('/courses', {
    method: 'POST',
    body: JSON.stringify({
      title: input.title.trim(),
      code: input.code?.trim() || undefined,
      mode: input.mode,
      organization: chapters ? 'CHAPTER' : undefined,
      // The server picks today and a single hidden week for the other modes, and "Chương 1" for chapters.
      startDate: full && !chapters ? input.startDate : undefined,
      totalWeeks: full && !chapters ? input.totalWeeks : undefined
    })
  });
}

export function getCourse(courseId: string): Promise<CourseDetail> {
  return apiRequest(`/courses/${encodeURIComponent(courseId)}`);
}

/** Renames a course; a blank code clears it. */
export function updateCourseInfo(courseId: string, input: { title: string; code: string; examDate?: string | null }): Promise<CourseDetail> {
  return apiRequest(`/courses/${encodeURIComponent(courseId)}`, { method: 'PATCH', body: JSON.stringify(input) });
}

/** "Xoá môn học": the server archives the course, so it disappears from every list but nothing is erased. */
export function archiveCourse(courseId: string): Promise<{ archived: true }> {
  return apiRequest(`/courses/${encodeURIComponent(courseId)}`, { method: 'DELETE' });
}

export function setCourseSharing(courseId: string, sharedWithServer: boolean): Promise<CourseDetail> {
  return apiRequest(`/courses/${encodeURIComponent(courseId)}`, { method: 'PATCH', body: JSON.stringify({ sharedWithServer }) });
}

/** Switches a FULL course between weeks and chapters; weeks keep their names and dates. */
export function setCourseOrganization(courseId: string, organization: CourseOrganization): Promise<CourseDetail> {
  return apiRequest(`/courses/${encodeURIComponent(courseId)}`, { method: 'PATCH', body: JSON.stringify({ organization }) });
}

export function addChapter(courseId: string, title: string): Promise<CourseDetail> {
  return apiRequest(`/courses/${encodeURIComponent(courseId)}/weeks`, { method: 'POST', body: JSON.stringify({ title: title.trim() }) });
}

export function renameWeek(weekId: string, title: string): Promise<CourseDetail> {
  return apiRequest(`/weeks/${encodeURIComponent(weekId)}`, { method: 'PATCH', body: JSON.stringify({ title: title.trim() }) });
}

/** Every chapter of the course, first to last. */
export function reorderChapters(courseId: string, weekIds: string[]): Promise<CourseDetail> {
  return apiRequest(`/courses/${encodeURIComponent(courseId)}/weeks/order`, { method: 'PUT', body: JSON.stringify({ weekIds }) });
}

/** Only an empty chapter, and never the last one (409 WEEK_NOT_EMPTY / WEEK_LAST_CHAPTER). */
export function deleteChapter(weekId: string): Promise<CourseDetail> {
  return apiRequest(`/weeks/${encodeURIComponent(weekId)}`, { method: 'DELETE' });
}
