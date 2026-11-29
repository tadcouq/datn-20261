import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { writeTutorCards } from './tutor-cards';

function fakePrisma(existingFronts: string[] = []) {
  const created: any[] = [];
  const prisma: any = {
    tutorEvent: {
      findFirst: async () => ({ payload: { refs: { 'slide:1': { slideId: 's1' }, 'capture:1': { captureId: 'c1' } } } })
    },
    slide: { findMany: async ({ where }: any) => [{ id: 's1', text: 'Hàm mất mát MSE đo sai số bình phương trung bình.' }].filter((s) => where.id.in.includes(s.id)) },
    capture: { findMany: async ({ where }: any) => [{ id: 'c1', ocrText: 'Gradient descent đi ngược chiều gradient.' }].filter((c) => where.id.in.includes(c.id) && where.ownerId === 'owner') },
    card: {
      findMany: async () => existingFronts.map((front) => ({ front })),
      createMany: async ({ data }: any) => { created.push(...data); return { count: data.length }; }
    }
  };
  return { prisma, created };
}

const base = { sessionId: 'session', ownerId: 'owner', weekId: 'week', runtime: 'CLAUDE_CLI' };

describe('writeTutorCards', () => {
  it('stores drafts tied to the cited slide, checking each quote against its source', async () => {
    const { prisma, created } = fakePrisma();
    const count = await writeTutorCards(prisma, { ...base, cards: [
      { front: 'MSE đo gì?', back: 'Sai số bình phương trung bình.', source: 'slide:1', quote: 'MSE đo sai số bình phương trung bình' },
      { front: 'Hướng của gradient descent?', back: 'Ngược chiều gradient.', source: 'capture:1', quote: 'cùng chiều gradient' },
      { front: 'Vì sao chia cho n?', back: 'Để lấy trung bình.' }
    ] });
    assert.equal(count, 3);
    assert.deepEqual(created.map((c) => [c.slideId, c.captureId, c.flag, c.sourceQuote]), [
      ['s1', null, 'OK', 'MSE đo sai số bình phương trung bình'],
      [null, null, 'SUSPECT', 'cùng chiều gradient'],
      [null, null, 'OK', '']
    ]);
    assert.ok(created.every((c) => c.state === 'DRAFT' && c.ownerId === 'owner' && c.weekId === 'week'
      && c.generator === 'TUTOR:CLAUDE_CLI' && c.promptVersion === 'tutor-v1'));
  });

  it('skips fronts the week already has and a quote with an unknown source', async () => {
    const { prisma, created } = fakePrisma(['MSE đo gì?']);
    const count = await writeTutorCards(prisma, { ...base, cards: [
      { front: 'MSE  đo gì ?', back: 'x' },
      { front: 'Câu mới', back: 'y', source: 'slide:9', quote: 'không có' }
    ] });
    assert.equal(count, 1);
    assert.deepEqual(created.map((c) => [c.front, c.slideId, c.flag]), [['Câu mới', null, 'SUSPECT']]);
  });

  it('writes nothing when there are no cards', async () => {
    const { prisma, created } = fakePrisma();
    assert.equal(await writeTutorCards(prisma, { ...base, cards: [] }), 0);
    assert.equal(created.length, 0);
  });
});
