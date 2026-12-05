import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { CardGeneration, StudyCard } from '../api/cards';
import { cardEdits, groupInboxByWeek, shouldPoll } from './card-inbox';

const week = (id: string, index: number, course = 'ML') => ({ id, index, title: `Tuần ${index}`, course: { id: course, title: course, code: null } });

function card(id: string, weekId: string, index: number, overrides: Partial<StudyCard> = {}): StudyCard {
  return {
    id, weekId, captureId: 'c', slideId: null, front: 'Q', back: 'A', sourceQuote: 'q', state: 'DRAFT', flag: 'OK',
    promptVersion: 'cards-v1', generator: 'FAKE:fake', reviewStep: 0, nextReviewAt: null,
    createdAt: `2026-11-01T00:00:0${id.length}Z`, updatedAt: '2026-11-01T00:00:00Z', week: week(weekId, index), ...overrides
  };
}

function generation(jobId: string, weekId: string, status: CardGeneration['status']): CardGeneration {
  return {
    jobId, captureId: `cap-${jobId}`, slideId: null, slideIndex: null, weekId, takenAt: '2026-11-01T00:00:00Z', status, attempts: 0,
    errorCode: status === 'FAILED' ? 'AI_PROVIDER_AUTH_FAILED' : null, errorMessage: null, createdAt: '2026-11-01T00:00:00Z',
    runsOnDevice: false, week: week(weekId, 9)
  };
}

it('groups drafts by week, newest week first, suspect cards last', () => {
  const sections = groupInboxByWeek([
    card('a', 'w1', 1, { flag: 'SUSPECT' }),
    card('bb', 'w1', 1),
    card('c', 'w3', 3),
    card('d', 'z1', 1, { week: { ...week('z1', 1, 'Anh văn') } })
  ], [generation('j1', 'w3', 'RUNNING')]);
  assert.deepEqual(sections.map((section) => section.week.id), ['z1', 'w3', 'w1']);
  assert.deepEqual(sections[2]!.cards.map((item) => item.id), ['bb', 'a']);
  assert.equal(sections[1]!.generations.length, 1);
});

it('keeps a section for a generation whose week has no drafts yet', () => {
  const sections = groupInboxByWeek([], [generation('j1', 'w9', 'FAILED')]);
  assert.equal(sections.length, 1);
  assert.equal(sections[0]!.week.title, 'Tuần 9');
});

it('polls only while a job is queued or running', () => {
  assert.equal(shouldPoll([generation('j1', 'w', 'FAILED')]), false);
  assert.equal(shouldPoll([generation('j1', 'w', 'FAILED'), generation('j2', 'w', 'QUEUED')]), true);
});

it('sends only the fields the user changed', () => {
  assert.equal(cardEdits({ front: 'Q', back: 'A' }, ' Q ', 'A'), null);
  assert.deepEqual(cardEdits({ front: 'Q', back: 'A' }, 'Q mới', 'A'), { front: 'Q mới' });
});
