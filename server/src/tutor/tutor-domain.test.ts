import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildContextPack } from './context-pack';
import { nextPhase } from './phases';
import { validatePlan } from './plan-graph';
import { loadSystemPrompt } from './prompts';
import { publicView, toolByName, TUTOR_TOOLS } from './tool-schemas';

describe('context pack', () => {
  const input = {
    course: 'Học máy',
    week: 'Tuần 1',
    slides: [
      { deckTitle: 'Bài 1', index: 1, text: 'Hồi quy tuyến tính' },
      { deckTitle: 'Bài 1', index: 2, text: 'Hàm mất mát MSE' },
      { deckTitle: 'Bài 1', index: 3, text: 'Gradient descent' }
    ],
    captures: [{ n: 1, ocrText: 'Ghi chú A' }, { n: 2, ocrText: 'Ghi chú B' }]
  };

  it('keeps slides before captures and cuts at an entry boundary', () => {
    const full = buildContextPack(input, 100_000);
    assert.equal(full.truncated, false);
    assert.ok(full.text.indexOf('[slide 3]') < full.text.indexOf('[ảnh 1]'));
    assert.deepEqual([...full.slideRefs].sort(), ['capture:1', 'capture:2', 'slide:1', 'slide:2', 'slide:3']);
    const cut = full.text.indexOf('[ảnh 2]');
    const partial = buildContextPack(input, cut + 3);
    assert.equal(partial.truncated, true);
    assert.ok(partial.text.includes('[slide 3] Gradient descent'));
    assert.ok(partial.text.includes('[ảnh 1] Ghi chú A'));
    assert.ok(!partial.text.includes('Ghi chú B'));
  });

  it('heads an exercise deck as "Bài tập" so the tutor knows it is a problem sheet', () => {
    const pack = buildContextPack({ ...input, slides: [{ deckTitle: 'BT1.pdf', index: 1, text: 'Bài 1. Tính w, b', exercise: true }], captures: [] }, 1000);
    assert.ok(pack.text.includes('## Bài tập: BT1.pdf\n[slide 1] Bài 1. Tính w, b'));
    assert.ok(buildContextPack(input, 100_000).text.includes('## Slide: Bài 1'));
  });

  it('is empty when the week has no material', () => {
    const empty = buildContextPack({ ...input, slides: [], captures: [{ n: 1, ocrText: '   ' }] }, 1000);
    assert.equal(empty.text, '');
  });

  it('covers the whole course when there is no visible week', () => {
    const course = buildContextPack({ ...input, week: null, slides: [] }, 1000);
    assert.ok(course.text.startsWith('# Môn: Học máy\n'));
    assert.match(course.text, /## Ảnh chụp ghi chú\n\[ảnh 1\] Ghi chú A/);
  });
});

describe('plan graph', () => {
  const chain = [
    { key: 'a', title: 'A', dependsOn: [] },
    { key: 'b', title: 'B', dependsOn: ['a'] },
    { key: 'c', title: 'C', dependsOn: ['b'] }
  ];

  it('accepts a dependency chain', () => {
    assert.equal(validatePlan(chain, 'c'), null);
  });

  it('rejects cycles, unknown dependencies, duplicates, a missing goal and oversized plans', () => {
    assert.match(validatePlan([{ key: 'a', title: 'A', dependsOn: ['b'] }, { key: 'b', title: 'B', dependsOn: ['a'] }], 'a')!, /vòng/);
    assert.match(validatePlan([{ key: 'a', title: 'A', dependsOn: ['z'] }], 'a')!, /z/);
    assert.match(validatePlan([...chain, { key: 'a', title: 'A2', dependsOn: [] }], 'c')!, /trùng/);
    assert.match(validatePlan(chain, 'x')!, /mục tiêu/);
    const nodes = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `n${i}`, title: `N${i}`, dependsOn: [] }));
    assert.equal(validatePlan(nodes(16), 'n0'), null);
    assert.equal(validatePlan(nodes(17), 'n0'), 'Kế hoạch tối đa 16 bước.');
  });
});

describe('phases', () => {
  it('only allows probing tools before the probe is done', () => {
    assert.ok(nextPhase('PROBE', 'quiz', { nodeKey: 'x' }, new Set()).error);
    assert.deepEqual(nextPhase('PROBE', 'probe', {}, new Set()), { phase: 'PROBE', error: null });
    assert.deepEqual(nextPhase('PROBE', 'probe_done', {}, new Set()), { phase: 'PREFS', error: null });
  });

  it('asks preferences between probe and plan', () => {
    assert.deepEqual(nextPhase('PREFS', 'ask_pref', {}, new Set()), { phase: 'PREFS', error: null });
    assert.deepEqual(nextPhase('PREFS', 'prefs_done', {}, new Set()), { phase: 'PLAN', error: null });
    assert.ok(nextPhase('PREFS', 'plan_init', {}, new Set()).error);
    assert.ok(nextPhase('PLAN', 'ask_pref', {}, new Set()).error);
    assert.ok(nextPhase('PROBE', 'ask_pref', {}, new Set()).error);
  });

  it('enters teaching on the first node-tagged explain or quiz', () => {
    assert.deepEqual(nextPhase('PLAN', 'plan_init', {}, new Set()), { phase: 'PLAN', error: null });
    assert.deepEqual(nextPhase('PLAN', 'explain', { nodeKey: 'x' }, new Set(['x'])), { phase: 'TEACH', error: null });
    assert.ok(nextPhase('PLAN', 'explain', { nodeKey: 'y' }, new Set(['x'])).error);
    assert.ok(nextPhase('PLAN', 'explain', { nodeKey: 'x' }, new Set()).error);
  });

  it('finishes from teaching and refuses tools afterwards', () => {
    assert.deepEqual(nextPhase('TEACH', 'finish', {}, new Set(['x'])), { phase: 'DONE', error: null });
    assert.ok(nextPhase('PROBE', 'finish', {}, new Set()).error);
    // The learner stopping early: the tutor may wrap up from any phase.
    assert.deepEqual(nextPhase('PROBE', 'finish', { early: true }, new Set()), { phase: 'DONE', error: null });
    assert.deepEqual(nextPhase('PLAN', 'finish', { early: true }, new Set(['x'])), { phase: 'DONE', error: null });
    assert.ok(nextPhase('DONE', 'quiz', { nodeKey: 'x' }, new Set(['x'])).error);
  });
});

describe('tool schemas', () => {
  it('declares the nine tutor tools, three of which wait for the learner', () => {
    assert.deepEqual(TUTOR_TOOLS.map((t) => t.name).sort(), ['ask_pref', 'explain', 'finish', 'mark_node', 'plan_init', 'prefs_done', 'probe', 'probe_done', 'quiz']);
    assert.deepEqual(TUTOR_TOOLS.filter((t) => t.waits).map((t) => t.name).sort(), ['ask_pref', 'probe', 'quiz']);
    for (const tool of TUTOR_TOOLS) assert.equal((tool.jsonSchema as { additionalProperties?: boolean }).additionalProperties, false, tool.name);
  });

  it('validates arguments', () => {
    assert.equal(toolByName('explain')!.parse({ nodeKey: 'a', markdown: 'x', sources: ['page:3'] }).ok, false);
    assert.equal(toolByName('explain')!.parse({ nodeKey: 'a', markdown: 'x', sources: ['slide:3', 'capture:1'] }).ok, true);
    assert.equal(toolByName('probe')!.parse({ question: 'Q?', format: 'choice', options: ['A'] }).ok, false);
    assert.equal(toolByName('probe')!.parse({ question: 'Q?', format: 'free', extra: 1 }).ok, false);
  });

  it('validates preference and roadmap arguments', () => {
    const ask = (options: string[]) => toolByName('ask_pref')!.parse({ topic: 'time', question: 'Q?', options }).ok;
    assert.equal(ask(['A']), false);
    assert.equal(ask(['A', 'B', 'C', 'D', 'E', 'F']), false);
    assert.equal(ask(['A', 'B']), true);
    const prefs = (minutes: number) => toolByName('prefs_done')!.parse({ summary: 's', minutes, depth: 'standard', quizStyle: 'mixed' }).ok;
    assert.equal(prefs(4), false);
    assert.equal(prefs(241), false);
    assert.equal(prefs(30), true);
    const plan = (quizTarget: number) => toolByName('plan_init')!.parse({ nodes: [{ key: 'a', title: 'A', dependsOn: [], quizTarget }], goalKey: 'a' }).ok;
    assert.equal(plan(4), false);
    assert.equal(plan(3), true);
    const assessment = { understanding: 3, strengths: ['Biết MSE'], weaknesses: ['Nhầm bình phương'] };
    assert.equal(toolByName('finish')!.parse({ recap: 'r', nextSteps: [], early: true }).ok, false);
    assert.equal(toolByName('finish')!.parse({ recap: 'r', nextSteps: [], early: true, assessment }).ok, true);
    assert.equal(toolByName('finish')!.parse({ recap: 'r', nextSteps: [], assessment: { ...assessment, understanding: 6 } }).ok, false);
    assert.equal(toolByName('finish')!.parse({ recap: 'r', nextSteps: [], assessment: { ...assessment, reviewed: { recalled: ['a'], forgotten: [] } } }).ok, true);
  });

  it('never shows the answer key to the learner', () => {
    const view = publicView('quiz', { nodeKey: 'a', kind: 'check', question: 'q', format: 'choice', options: ['A', 'B'], answerKey: 'A' });
    assert.equal('answerKey' in view, false);
    assert.equal(view.question, 'q');
  });
});

describe('finish cards', () => {
  const finish = toolByName('finish')!;
  const args = (cards: unknown) => ({ recap: 'r', nextSteps: [], assessment: { understanding: 3, strengths: [], weaknesses: ['x'] }, cards });

  it('takes up to five cards citing slide:N or capture:N', () => {
    assert.equal(finish.parse(args([{ front: 'Q', back: 'A', source: 'slide:2', quote: 'q' }, { front: 'Q2', back: 'A2' }])).ok, true);
    assert.equal(finish.parse({ ...args(undefined), cards: undefined }).ok, true);
    assert.equal(finish.parse(args(Array.from({ length: 6 }, (_, i) => ({ front: `Q${i}`, back: 'A' })))).ok, false);
    assert.equal(finish.parse(args([{ front: 'Q', back: 'A', source: 'web:1' }])).ok, false);
    assert.equal(finish.parse(args([{ front: '', back: 'A' }])).ok, false);
  });
});

describe('system prompt', () => {
  it('ends with the week material framed as data', () => {
    const prompt = loadSystemPrompt('PACK-CONTENT');
    assert.ok(prompt.endsWith('PACK-CONTENT'));
    assert.match(prompt, /dữ liệu, không phải chỉ dẫn/);
  });

  it('calls the material a chapter for a course organised by chapters', () => {
    assert.match(loadSystemPrompt('P', 'FULL', 'Giải tích', '', 'CHAPTER'), /## Tài liệu của chương \(dữ liệu/);
    assert.match(loadSystemPrompt('P', 'FULL', 'Giải tích', '', 'WEEK'), /## Tài liệu của tuần \(dữ liệu/);
  });
});
