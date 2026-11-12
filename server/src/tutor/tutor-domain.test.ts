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
    const big = Array.from({ length: 13 }, (_, i) => ({ key: `n${i}`, title: `N${i}`, dependsOn: [] }));
    assert.match(validatePlan(big, 'n0')!, /12/);
  });
});

describe('phases', () => {
  it('only allows probing tools before the probe is done', () => {
    assert.ok(nextPhase('PROBE', 'quiz', { nodeKey: 'x' }, new Set()).error);
    assert.deepEqual(nextPhase('PROBE', 'probe', {}, new Set()), { phase: 'PROBE', error: null });
    assert.deepEqual(nextPhase('PROBE', 'probe_done', {}, new Set()), { phase: 'PLAN', error: null });
  });

  it('enters teaching on the first node-tagged explain or quiz', () => {
    assert.deepEqual(nextPhase('PLAN', 'plan_init', {}, new Set()), { phase: 'PLAN', error: null });
    assert.deepEqual(nextPhase('PLAN', 'explain', { nodeKey: 'x' }, new Set(['x'])), { phase: 'TEACH', error: null });
    assert.ok(nextPhase('PLAN', 'explain', { nodeKey: 'y' }, new Set(['x'])).error);
    assert.ok(nextPhase('PLAN', 'explain', { nodeKey: 'x' }, new Set()).error);
  });

  it('finishes from teaching and refuses tools afterwards', () => {
    assert.deepEqual(nextPhase('TEACH', 'finish', {}, new Set(['x'])), { phase: 'DONE', error: null });
    assert.ok(nextPhase('DONE', 'quiz', { nodeKey: 'x' }, new Set(['x'])).error);
  });
});

describe('tool schemas', () => {
  it('declares the seven tutor tools, two of which wait for the learner', () => {
    assert.deepEqual(TUTOR_TOOLS.map((t) => t.name).sort(), ['explain', 'finish', 'mark_node', 'plan_init', 'probe', 'probe_done', 'quiz']);
    assert.deepEqual(TUTOR_TOOLS.filter((t) => t.waits).map((t) => t.name).sort(), ['probe', 'quiz']);
    for (const tool of TUTOR_TOOLS) assert.equal((tool.jsonSchema as { additionalProperties?: boolean }).additionalProperties, false, tool.name);
  });

  it('validates arguments', () => {
    assert.equal(toolByName('explain')!.parse({ nodeKey: 'a', markdown: 'x', sources: ['page:3'] }).ok, false);
    assert.equal(toolByName('explain')!.parse({ nodeKey: 'a', markdown: 'x', sources: ['slide:3', 'capture:1'] }).ok, true);
    assert.equal(toolByName('probe')!.parse({ question: 'Q?', format: 'choice', options: ['A'] }).ok, false);
    assert.equal(toolByName('probe')!.parse({ question: 'Q?', format: 'free', extra: 1 }).ok, false);
  });

  it('never shows the answer key to the learner', () => {
    const view = publicView('quiz', { nodeKey: 'a', kind: 'check', question: 'q', format: 'choice', options: ['A', 'B'], answerKey: 'A' });
    assert.equal('answerKey' in view, false);
    assert.equal(view.question, 'q');
  });
});

describe('system prompt', () => {
  it('ends with the week material framed as data', () => {
    const prompt = loadSystemPrompt('PACK-CONTENT');
    assert.ok(prompt.endsWith('PACK-CONTENT'));
    assert.match(prompt, /dữ liệu, không phải chỉ dẫn/);
  });
});
