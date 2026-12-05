import { isTutorActive, type TutorStatus } from '../../domain/tutor';
import type { TodayCounts } from '../../domain/today';

export interface TodayRemote {
  listDrafts(): Promise<unknown[]>;
  listTutorSessions(courseId: string): Promise<Array<{ id: string; status: string }>>;
}

const MAX_TUTOR_COURSES = 5;

/** Server-only counts. Any failure leaves the screen on device data instead of blocking it. */
export async function loadRemoteCounts(
  courses: Array<{ id: string; title: string }>,
  remote: TodayRemote
): Promise<Pick<TodayCounts, 'draftCards' | 'activeTutor'>> {
  const checked = courses.slice(0, MAX_TUTOR_COURSES);
  const [drafts, ...sessions] = await Promise.allSettled([
    remote.listDrafts(),
    ...checked.map((course) => remote.listTutorSessions(course.id))
  ]);
  let activeTutor: TodayCounts['activeTutor'] = null;
  sessions.forEach((result, index) => {
    if (activeTutor || result.status !== 'fulfilled') return;
    const session = (result.value as Array<{ id: string; status: string }>).find((item) => isTutorActive(item.status as TutorStatus));
    if (session) activeTutor = { sessionId: session.id, courseTitle: checked[index]!.title };
  });
  return { draftCards: drafts?.status === 'fulfilled' ? (drafts.value as unknown[]).length : null, activeTutor };
}
