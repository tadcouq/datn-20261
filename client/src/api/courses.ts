import { apiRequest } from './http';

/** Chosen when the course is created and never changed. TUTOR_FREE and PHOTO_NOTES have one hidden week. */
export type CourseMode = 'TUTOR_FREE' | 'PHOTO_NOTES' | 'FULL';

export interface CourseWeek {
  id: string;
  index: number;
  title: string;
  startDate: string;
  endDate: string;
}

export interface CourseSummary {
  id: string;
  title: string;
  code: string | null;
  startDate: string;
  totalWeeks: number;
  mode: CourseMode;
  /** Readable by every other member of the server (FULL and PHOTO_NOTES only). */
  sharedWithServer: boolean;
  currentWeekId: string | null;
  currentWeekIndex: number;
  weeks: CourseWeek[];
  createdAt: string;
  updatedAt: string;
}

export type CourseDetail = CourseSummary;

export function listCourses(): Promise<CourseSummary[]> {
  return apiRequest('/courses');
}

export function createCourse(input: { title: string; code?: string; mode: CourseMode; startDate: string; totalWeeks: number }): Promise<CourseDetail> {
  const full = input.mode === 'FULL';
  return apiRequest('/courses', {
    method: 'POST',
    body: JSON.stringify({
      title: input.title.trim(),
      code: input.code?.trim() || undefined,
      mode: input.mode,
      // The server picks today and a single hidden week for the other modes.
      startDate: full ? input.startDate : undefined,
      totalWeeks: full ? input.totalWeeks : undefined
    })
  });
}

export function getCourse(courseId: string): Promise<CourseDetail> {
  return apiRequest(`/courses/${encodeURIComponent(courseId)}`);
}

export function setCourseSharing(courseId: string, sharedWithServer: boolean): Promise<CourseDetail> {
  return apiRequest(`/courses/${encodeURIComponent(courseId)}`, { method: 'PATCH', body: JSON.stringify({ sharedWithServer }) });
}
