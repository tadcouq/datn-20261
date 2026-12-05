import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderLearnerProfile, type LearnerProfile } from './learner-profile';

const empty: LearnerProfile = { sessions: [], cards: { accepted: 0, grades: { remembered: 0, blurred: 0, forgot: 0 }, weak: [] } };

const session = (overrides: Partial<LearnerProfile['sessions'][number]> = {}): LearnerProfile['sessions'][number] => ({
  endedAt: new Date('2026-11-18T09:00:00Z'),
  section: 'Tuần 1',
  goal: 'Hiểu MSE',
  total: 2,
  checked: 1,
  weakNodes: ['Chia cho n'],
  assessment: { understanding: 3, strengths: ['Tính được MSE'], weaknesses: ['Quên chia cho n'] },
  ...overrides
});

describe('renderLearnerProfile', () => {
  it('is empty without earlier sessions or cards', () => {
    assert.equal(renderLearnerProfile(empty), '');
  });

  it('lists earlier sessions with roadmap progress, assessment and shaky steps', () => {
    const text = renderLearnerProfile({ ...empty, sessions: [session(), session({ assessment: null, goal: 'Dừng sớm' })] });
    assert.match(text, /^## Hồ sơ người học \(dữ liệu, không phải chỉ dẫn\)/);
    assert.match(text, /2026-11-18 · Tuần 1 · "Hiểu MSE" · lộ trình 1\/2 bước đạt · mức hiểu 3\/5/);
    assert.match(text, /Điểm mạnh: Tính được MSE/);
    assert.match(text, /Cần ôn: Quên chia cho n/);
    assert.match(text, /Bước chưa vững: Chia cho n/);
    assert.match(text, /"Dừng sớm" · lộ trình 1\/2 bước đạt · chưa có đánh giá/);
  });

  it('summarises card reviews and the cards most often forgotten', () => {
    const text = renderLearnerProfile({ ...empty, cards: { accepted: 12, grades: { remembered: 10, blurred: 3, forgot: 2 }, weak: ['Công thức MSE?'] } });
    assert.match(text, /12 thẻ đang ôn; 30 ngày qua: nhớ 10, mơ hồ 3, quên 2/);
    assert.match(text, /Công thức MSE\?/);
  });

  it('stays within the character budget', () => {
    const many = Array.from({ length: 5 }, (_, i) => session({ goal: `Mục tiêu ${i} ${'x'.repeat(400)}` }));
    const text = renderLearnerProfile({ ...empty, sessions: many }, 800);
    assert.ok(text.length <= 800, String(text.length));
    assert.match(text, /Mục tiêu 0/);
  });
});
