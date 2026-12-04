import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadRemoteCounts, type TodayRemote } from './load-today';

const courses = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }];

describe('loadRemoteCounts', () => {
  it('stays quiet when the server cannot be reached', async () => {
    const remote: TodayRemote = {
      listDrafts: () => Promise.reject(new Error('offline')),
      listTutorSessions: () => Promise.reject(new Error('offline'))
    };
    assert.deepEqual(await loadRemoteCounts(courses, remote), { draftCards: null, activeTutor: null });
  });

  it('counts drafts and finds a tutor session waiting for the learner', async () => {
    const remote: TodayRemote = {
      listDrafts: async () => [{}, {}, {}],
      listTutorSessions: async (courseId) => courseId === 'b' ? [{ id: 's1', status: 'WAITING_LEARNER' }] : []
    };
    assert.deepEqual(await loadRemoteCounts(courses, remote), { draftCards: 3, activeTutor: { sessionId: 's1', courseTitle: 'B' } });
  });

  it('ignores finished tutor sessions', async () => {
    const remote: TodayRemote = {
      listDrafts: async () => [],
      listTutorSessions: async () => [{ id: 's1', status: 'ENDED' }]
    };
    assert.deepEqual(await loadRemoteCounts(courses, remote), { draftCards: 0, activeTutor: null });
  });
});
