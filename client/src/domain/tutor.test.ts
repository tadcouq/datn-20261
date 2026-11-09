import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createSseParser, isTutorActive, mergeEvents, parseMarkdown, reduceTutor, sourceLabel, type TutorEvent } from './tutor';

const ev = (seq: number, kind: string, payload: unknown): TutorEvent => ({ seq, kind, payload });
const REFS = { 'slide:1': { slideId: 's1', deckId: 'd1', index: 3 }, 'capture:1': { captureId: 'c1' } };

const LESSON: TutorEvent[] = [
  ev(1, 'goal', { goal: 'Hiểu MSE', refs: REFS, truncated: false }),
  ev(2, 'tool_call', { toolCallId: 't1', name: 'probe', waits: true, args: { question: 'MSE đo gì?', format: 'free' } }),
  ev(3, 'learner_answer', { toolCallId: 't1', answer: 'Sai số', confidence: 2 }),
  ev(4, 'tool_call', { toolCallId: 't2', name: 'probe_done', waits: false, args: { summary: 'Biết sơ', known: ['sai số'], gaps: ['bình phương'] } }),
  ev(5, 'phase_change', { from: 'PROBE', to: 'PLAN' }),
  ev(6, 'tool_call', { toolCallId: 't3', name: 'plan_init', waits: false, args: { nodes: [{ key: 'mse', title: 'MSE', dependsOn: [] }], goalKey: 'mse' } }),
  ev(7, 'tool_call', { toolCallId: 't4', name: 'explain', waits: false, args: { nodeKey: 'mse', markdown: 'MSE là **trung bình**.', sources: ['slide:1'] } }),
  ev(8, 'tool_call', { toolCallId: 't5', name: 'mark_node', waits: false, args: { nodeKey: 'mse', status: 'TAUGHT' } }),
  ev(9, 'assistant_text', { text: 'Giờ kiểm tra nhé.' }),
  ev(10, 'tool_call', { toolCallId: 't6', name: 'quiz', waits: true, args: { nodeKey: 'mse', kind: 'check', question: 'Chọn đúng?', format: 'choice', options: ['A', 'B'] } })
];

describe('reduceTutor', () => {
  it('turns stored events into a timeline, plan and the question waiting for the learner', () => {
    const state = reduceTutor(LESSON);
    assert.deepEqual(state.items.map((item) => item.type), ['goal', 'question', 'answer', 'summary', 'plan', 'explain', 'tutor_text', 'question']);
    assert.equal(state.goal, 'Hiểu MSE');
    assert.deepEqual(state.nodes, [{ key: 'mse', title: 'MSE', status: 'TAUGHT', note: null }]);
    assert.deepEqual(state.pending, { toolCallId: 't6', kind: 'check', question: 'Chọn đúng?', options: ['A', 'B'], nodeTitle: 'MSE' });
    const explain = state.items.find((item) => item.type === 'explain');
    assert.equal(explain?.type === 'explain' && explain.nodeTitle, 'MSE');
    assert.deepEqual(explain?.type === 'explain' && explain.sources, ['slide:1']);
    assert.equal(state.ended, null);
  });

  it('marks an answered question and clears the pending one', () => {
    const state = reduceTutor([...LESSON, ev(11, 'learner_answer', { toolCallId: 't6', answer: 'A' })]);
    assert.equal(state.pending, null);
    const first = state.items.find((item) => item.type === 'question');
    assert.equal(first?.type === 'question' && first.answered, true);
  });

  it('records the end of a lesson and drops any open question', () => {
    const state = reduceTutor([...LESSON, ev(11, 'ended', { by: 'tutor', recap: 'Xong', nextSteps: ['Ôn lại'] })]);
    assert.deepEqual(state.ended, { by: 'tutor', recap: 'Xong', nextSteps: ['Ôn lại'] });
    assert.equal(state.pending, null);
  });

  it('shows errors and ignores internal tool results', () => {
    const state = reduceTutor([ev(1, 'tool_result', { ok: false, error: 'bad args' }), ev(2, 'error', { message: 'Claude quá thời gian trả lời.' })]);
    assert.deepEqual(state.items, [{ type: 'error', seq: 2, message: 'Claude quá thời gian trả lời.' }]);
  });

  it('keeps a finish tool call out of the timeline (the ended event carries the recap)', () => {
    const state = reduceTutor([ev(1, 'tool_call', { toolCallId: 'f', name: 'finish', waits: false, args: { recap: 'r', nextSteps: [] } })]);
    assert.deepEqual(state.items, []);
  });
});

describe('mergeEvents', () => {
  it('dedupes by sequence and keeps order when the stream replays', () => {
    const merged = mergeEvents([ev(1, 'a', {}), ev(3, 'c', {})], [ev(3, 'c', {}), ev(2, 'b', {}), ev(4, 'd', {})]);
    assert.deepEqual(merged.map((e) => e.seq), [1, 2, 3, 4]);
  });
});

describe('isTutorActive', () => {
  it('treats running, waiting and idle sessions as resumable', () => {
    assert.equal(isTutorActive('RUNNING'), true);
    assert.equal(isTutorActive('WAITING_LEARNER'), true);
    assert.equal(isTutorActive('IDLE'), true);
    assert.equal(isTutorActive('ENDED'), false);
    assert.equal(isTutorActive('FAILED'), false);
  });
});

describe('createSseParser', () => {
  it('splits frames across chunks and ignores comments', () => {
    const parser = createSseParser();
    assert.deepEqual(parser.push(': heartbeat\n\nid: 4\nevent: tutor\ndata: {"seq":4'), []);
    assert.deepEqual(parser.push(',"kind":"x"}\n\nevent: delta\r\ndata: {"text":"hi"}\r\n\r\n'), [
      { event: 'tutor', id: '4', data: '{"seq":4,"kind":"x"}' },
      { event: 'delta', id: null, data: '{"text":"hi"}' }
    ]);
  });
});

describe('parseMarkdown', () => {
  it('renders the subset tutors write: headings, bullets, numbers, bold, italic and code', () => {
    const blocks = parseMarkdown('## Ý chính\n\nMSE là **trung bình** của *bình phương*.\n- dùng `numpy`\n1. bước một\n\nĐoạn hai\ndòng nối');
    assert.deepEqual(blocks, [
      { type: 'heading', spans: [{ text: 'Ý chính' }] },
      { type: 'paragraph', spans: [{ text: 'MSE là ' }, { text: 'trung bình', bold: true }, { text: ' của ' }, { text: 'bình phương', italic: true }, { text: '.' }] },
      { type: 'bullet', marker: '•', spans: [{ text: 'dùng ' }, { text: 'numpy', code: true }] },
      { type: 'bullet', marker: '1.', spans: [{ text: 'bước một' }] },
      { type: 'paragraph', spans: [{ text: 'Đoạn hai dòng nối' }] }
    ]);
  });

  it('leaves unmatched markers as text', () => {
    assert.deepEqual(parseMarkdown('2 * 3 = 6'), [{ type: 'paragraph', spans: [{ text: '2 * 3 = 6' }] }]);
  });
});

describe('sourceLabel', () => {
  it('names a cited slide by its page and a capture by its number', () => {
    assert.deepEqual(sourceLabel('slide:1', REFS), { kind: 'slide', number: 3 });
    assert.deepEqual(sourceLabel('capture:1', REFS), { kind: 'capture', number: 1 });
    assert.deepEqual(sourceLabel('slide:9', REFS), { kind: 'slide', number: 9 });
  });
});
