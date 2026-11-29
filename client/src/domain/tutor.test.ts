import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createSseParser, isTutorActive, mergeEvents, nodesFromDetail, parseMarkdown, pickTutorRuntime, planOutline, planProgress, reduceTutor, sourceLabel, titleLines, type TutorEvent } from './tutor';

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
    assert.deepEqual(state.nodes, [{ key: 'mse', title: 'MSE', status: 'TAUGHT', note: null, dependsOn: [], summary: null, quizTarget: 1, quizAsked: 1 }]);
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
    assert.deepEqual(state.ended, { by: 'tutor', recap: 'Xong', nextSteps: ['Ôn lại'], assessment: null, cards: 0 });
    const withCards = reduceTutor([...LESSON, ev(11, 'ended', { by: 'tutor', recap: 'Xong', nextSteps: [], cards: 3 })]);
    assert.equal(withCards.ended?.cards, 3);
    assert.equal(reduceTutor([...LESSON, ev(11, 'ended', { by: 'tutor', cards: 'many' })]).ended?.cards, 0);
    assert.equal(state.pending, null);
  });

  it('shows errors and ignores internal tool results', () => {
    const state = reduceTutor([ev(1, 'tool_result', { ok: false, error: 'bad args' }), ev(2, 'error', { message: 'Claude quá thời gian trả lời.' })]);
    assert.deepEqual(state.items, [{ type: 'error', seq: 2, message: 'Claude quá thời gian trả lời.' }]);
  });

  it('reads the tutor assessment from the ended event and ignores malformed ones', () => {
    const assessment = { understanding: 4, strengths: ['Tính được MSE'], weaknesses: ['Quên chia n'], reviewed: { recalled: ['R²'], forgotten: [] } };
    const state = reduceTutor([...LESSON, ev(11, 'ended', { by: 'learner', recap: 'Dừng sớm', nextSteps: [], assessment })]);
    assert.deepEqual(state.ended, { by: 'learner', recap: 'Dừng sớm', nextSteps: [], assessment, cards: 0 });
    assert.equal(reduceTutor([ev(1, 'ended', { by: 'tutor', assessment: { understanding: 9, strengths: [], weaknesses: [] } })]).ended?.assessment, null);
    assert.equal(reduceTutor([ev(1, 'ended', { by: 'learner' })]).ended?.assessment, null);
  });

  it('shows the wrap-up state after the learner stops, without the open question', () => {
    const state = reduceTutor([...LESSON, ev(11, 'ending', {})]);
    assert.equal(state.ending, true);
    assert.equal(state.pending, null);
    assert.equal(reduceTutor([...LESSON, ev(11, 'ending', {}), ev(12, 'ended', { by: 'learner' })]).ending, false);
  });

  it('keeps a finish tool call out of the timeline (the ended event carries the recap)', () => {
    const state = reduceTutor([ev(1, 'tool_call', { toolCallId: 'f', name: 'finish', waits: false, args: { recap: 'r', nextSteps: [] } })]);
    assert.deepEqual(state.items, []);
  });
});

describe('reduceTutor roadmap', () => {
  const plan = ev(1, 'tool_call', { toolCallId: 'p', name: 'plan_init', waits: false, args: { nodes: [
    { key: 'a', title: 'A', dependsOn: [], summary: 'Nền tảng', quizTarget: 2 },
    { key: 'b', title: 'B', dependsOn: ['a'] }
  ] } });
  const quiz = (seq: number, nodeKey: string, kind: string) => ev(seq, 'tool_call', { toolCallId: `q${seq}`, name: 'quiz', waits: true, args: { nodeKey, kind, question: '?', format: 'free' } });

  it('keeps dependsOn, summary and quizTarget (default 1) from plan_init', () => {
    const { nodes } = reduceTutor([plan]);
    assert.deepEqual(nodes[0], { key: 'a', title: 'A', status: 'UNKNOWN', note: null, dependsOn: [], summary: 'Nền tảng', quizTarget: 2, quizAsked: 0 });
    assert.deepEqual(nodes[1], { key: 'b', title: 'B', status: 'UNKNOWN', note: null, dependsOn: ['a'], summary: null, quizTarget: 1, quizAsked: 0 });
  });

  it('counts check quizzes per node and ignores predict ones', () => {
    const { nodes } = reduceTutor([plan, quiz(2, 'a', 'check'), quiz(3, 'a', 'predict'), quiz(4, 'a', 'check'), quiz(5, 'b', 'predict')]);
    assert.equal(nodes[0]!.quizAsked, 2);
    assert.equal(nodes[1]!.quizAsked, 0);
  });

  it('follows the latest explain or quiz as the active node', () => {
    assert.equal(reduceTutor([plan]).activeNodeKey, null);
    const explain = ev(2, 'tool_call', { toolCallId: 'e', name: 'explain', waits: false, args: { nodeKey: 'a', markdown: 'x', sources: [] } });
    assert.equal(reduceTutor([plan, explain]).activeNodeKey, 'a');
    assert.equal(reduceTutor([plan, explain, quiz(3, 'b', 'check')]).activeNodeKey, 'b');
  });

  it('turns ask_pref into a pending pref question and prefs_done into preferences', () => {
    const ask = ev(1, 'tool_call', { toolCallId: 'k', name: 'ask_pref', waits: true, args: { topic: 'time', question: 'Bạn có bao nhiêu phút?', options: ['15', '30'] } });
    const asked = reduceTutor([ask]);
    assert.deepEqual(asked.pending, { toolCallId: 'k', kind: 'pref', question: 'Bạn có bao nhiêu phút?', options: ['15', '30'], nodeTitle: null });
    assert.equal(asked.preferences, null);
    const done = reduceTutor([ask, ev(2, 'learner_answer', { toolCallId: 'k', answer: '30' }),
      ev(3, 'tool_call', { toolCallId: 'd', name: 'prefs_done', waits: false, args: { summary: 'Học nhanh', minutes: 30, depth: 'basic', quizStyle: 'mixed', notes: 'ít lý thuyết' } })]);
    assert.deepEqual(done.preferences, { summary: 'Học nhanh', minutes: 30, depth: 'basic', quizStyle: 'mixed', notes: 'ít lý thuyết' });
    assert.equal(done.pending, null);
  });

  it('resets counts and the active node when a second plan_init arrives', () => {
    const state = reduceTutor([plan, quiz(2, 'a', 'check'), ev(3, 'tool_call', { toolCallId: 'p2', name: 'plan_init', waits: false, args: { nodes: [{ key: 'a', title: 'A', dependsOn: [] }] } })]);
    assert.equal(state.nodes.length, 1);
    assert.equal(state.nodes[0]!.quizAsked, 0);
    assert.equal(state.activeNodeKey, null);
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

describe('roadmap surfaces', () => {
  it('maps server nodes to graph nodes with defaults', () => {
    const nodes = nodesFromDetail({ nodes: [
      { key: 'a', title: 'A', dependsOn: [], status: 'CHECKED', note: null, summary: 'S', quizTarget: 3, quizAsked: 2 },
      { key: 'b', title: 'B', dependsOn: ['a'], status: 'UNKNOWN', note: 'n' }
    ] });
    assert.deepEqual(nodes[0], { key: 'a', title: 'A', status: 'CHECKED', note: null, dependsOn: [], summary: 'S', quizTarget: 3, quizAsked: 2 });
    assert.deepEqual(nodes[1], { key: 'b', title: 'B', status: 'UNKNOWN', note: 'n', dependsOn: ['a'], summary: null, quizTarget: 1, quizAsked: 0 });
  });

  it('keeps nodeKey on question and explain items', () => {
    const state = reduceTutor([
      ev(1, 'tool_call', { toolCallId: 'p', name: 'plan_init', args: { nodes: [{ key: 'a', title: 'A', dependsOn: [] }] } }),
      ev(2, 'tool_call', { toolCallId: 'e', name: 'explain', args: { nodeKey: 'a', markdown: 'x', sources: [] } }),
      ev(3, 'tool_call', { toolCallId: 'q', name: 'quiz', args: { nodeKey: 'a', kind: 'check', question: '?', format: 'free' } }),
      ev(4, 'tool_call', { toolCallId: 'r', name: 'probe', args: { question: '??', format: 'free' } })
    ]);
    const keys = state.items.flatMap((item) => item.type === 'question' || item.type === 'explain' ? [item.nodeKey] : []);
    assert.deepEqual(keys, ['a', 'a', null]);
  });

  it('computes plan progress', () => {
    assert.deepEqual(planProgress({ total: 4, known: 1, checked: 1 }), { done: 1, total: 4, ratio: 0.25 });
    assert.deepEqual(planProgress({ total: 0, known: 0, checked: 0 }), { done: 0, total: 0, ratio: 0 });
    assert.equal(planProgress({ total: 2, known: 0, checked: 5 }).done, 2);
  });

  it('prefers the tutor runtime and falls back to claudeAgent', () => {
    assert.equal(pickTutorRuntime({ tutor: 'T', claudeAgent: 'C' }), 'T');
    assert.equal(pickTutorRuntime({ claudeAgent: 'C' }), 'C');
    assert.equal(pickTutorRuntime({}), null);
  });
});

describe('roadmap outline and node titles', () => {
  const node = (key: string, title: string, dependsOn: string[] = []) => ({ key, title, dependsOn, status: 'UNKNOWN' as const, note: null, summary: null, quizTarget: 1, quizAsked: 0 });

  it('orders the steps by dependency depth, then as the graph draws them left to right', () => {
    const order = planOutline([node('d', 'D', ['b', 'c']), node('c', 'C', ['a']), node('a', 'A'), node('b', 'B', ['a'])]).map((n) => n.key);
    assert.deepEqual(order, ['a', 'c', 'b', 'd']);
  });

  it('wraps a title into at most three lines and ellipsises the rest', () => {
    assert.deepEqual(titleLines('MSE'), ['MSE']);
    assert.deepEqual(titleLines('Hàm mất mát MSE và vì sao phải bình phương sai số trước khi lấy trung bình cộng'), ['Hàm mất mát MSE và vì', 'sao phải bình phương sai', 'số trước khi lấy trung…']);
    assert.ok(titleLines('x'.repeat(60)).every((line) => line.length <= 25));
  });
});
