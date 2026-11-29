import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { ClaudeTutorRuntime } from '../ai/tutor-runtime/claude-runtime';
import { TutorRuntimeRegistry } from '../ai/tutor-runtime/registry';
import type { TutorRuntime } from '../ai/tutor-runtime/types';
import { fakeCli, type FakeStep } from '../ai/claude-cli/testing/fake-cli';
import type { CourseMode } from '@prisma/client';
import { TutorService } from './tutor.service';

const OWNER = { id: '00000000-0000-4000-8000-000000000001', email: 'owner@studysnap.local' };
const WEEK = '00000000-0000-4000-8000-0000000000aa';

/** In-memory stand-in for the Prisma calls the tutor makes. */
function fakePrisma(options: { emptyWeek?: boolean; slowPhaseUpdate?: boolean; mode?: CourseMode; captures?: { id: string; ocrText: string }[]; cards?: { front: string; grades: string[] }[] } = {}) {
  const setting = { tutorRuntime: 'CLAUDE_CLI' };
  const sessions: any[] = [];
  const events: any[] = [];
  const nodes: any[] = [];
  const audits: any[] = [];
  const captureQueries: any[] = [];
  const createdCards: any[] = [];
  let id = 0;
  const match = (row: any, where: any = {}) => Object.entries(where).every(([k, v]: [string, any]) =>
    v && typeof v === 'object' && 'in' in v ? v.in.includes(row[k]) : row[k] === v);
  const prisma: any = {
    week: {
      findFirst: async ({ where }: any) => where.id === WEEK && where.course.ownerId === OWNER.id
        ? { id: WEEK, courseId: 'course-1', title: options.mode && options.mode !== 'FULL' ? 'Chung' : 'Tuần 1', course: { title: 'Học máy', mode: options.mode ?? 'FULL' } } : null
    },
    deck: {
      findMany: async () => options.emptyWeek ? [] : [{ id: 'd1', fileName: 'bai1.pdf', slides: [
        { id: 's1', index: 1, text: 'Hồi quy tuyến tính dự đoán biến liên tục.' },
        { id: 's2', index: 2, text: 'Hàm mất mát MSE đo sai số bình phương trung bình.' }
      ] }]
    },
    capture: { findMany: async ({ where }: any) => { captureQueries.push(where); return options.captures ?? []; } },
    card: {
      findMany: async () => (options.cards ?? []).map((c) => ({ front: c.front, reviews: c.grades.slice(0, 1).map((grade) => ({ grade })) })),
      createMany: async ({ data }: any) => { createdCards.push(...data); return { count: data.length }; }
    },
    slide: { findMany: async ({ where }: any) => [{ id: 's2', text: 'Hàm mất mát MSE đo sai số bình phương trung bình.' }].filter((s) => where.id.in.includes(s.id)) },
    cardReview: { findMany: async () => (options.cards ?? []).flatMap((c) => c.grades.map((grade) => ({ grade }))) },
    userAiProvider: { findUnique: async () => null },
    serverSetting: { findUnique: async () => setting },
    auditLog: { create: async ({ data }: any) => audits.push(data) },
    tutorSession: {
      create: async ({ data }: any) => { const row = { id: `00000000-0000-4000-8000-${String(++id).padStart(12, '0')}`, phase: 'PROBE', preferences: null, status: 'RUNNING', inputTokens: 0, outputTokens: 0, costUsd: null, lastError: null, cliVersion: null, endedAt: null, createdAt: new Date(), ...data }; sessions.push(row); return row; },
      findFirst: async ({ where }: any) => sessions.find((s) => match(s, where)) ?? null,
      findMany: async ({ where: { week, ...where } }: any) => week?.courseId && week.courseId !== 'course-1' ? [] : sessions.filter((s) => match(s, where))
        .map((s) => ({ ...s, week: { title: 'Tuần 1' }, nodes: nodes.filter((n) => n.sessionId === s.id).map((n) => ({ status: n.status, title: n.title })) })),
      update: async ({ where, data }: any) => {
        if (options.slowPhaseUpdate && data.phase) await new Promise((resolve) => setTimeout(resolve, 100));
        const row = sessions.find((s) => s.id === where.id);
        for (const [k, v] of Object.entries(data)) row[k] = v && typeof v === 'object' && 'increment' in (v as any) ? row[k] + (v as any).increment : v;
        return row;
      }
    },
    tutorEvent: {
      create: async ({ data }: any) => { if (events.some((e) => e.sessionId === data.sessionId && e.seq === data.seq)) throw new Error('unique seq'); events.push({ ...data, createdAt: new Date() }); return data; },
      findMany: async ({ where, orderBy, take }: any) => {
        let rows = events.filter((e) => e.sessionId === where.sessionId && (!where.seq || e.seq > where.seq.gt));
        rows = rows.sort((a, b) => (orderBy?.seq === 'desc' ? b.seq - a.seq : a.seq - b.seq));
        return take ? rows.slice(0, take) : rows;
      },
      findFirst: async ({ where }: any) => events.find((e) => e.sessionId === where.sessionId && e.kind === where.kind) ?? null,
      aggregate: async ({ where }: any) => ({ _max: { seq: Math.max(0, ...events.filter((e) => e.sessionId === where.sessionId).map((e) => e.seq)) || null } })
    },
    tutorPlanNode: {
      deleteMany: async ({ where }: any) => { for (let i = nodes.length - 1; i >= 0; i--) if (nodes[i].sessionId === where.sessionId) nodes.splice(i, 1); },
      createMany: async ({ data }: any) => { nodes.push(...data.map((n: any) => ({ status: 'UNKNOWN', note: null, summary: null, quizTarget: 1, quizAsked: 0, ...n }))); },
      updateMany: async ({ where, data }: any) => {
        nodes.filter((n) => match(n, where)).forEach((n) => { for (const [k, v] of Object.entries(data)) n[k] = v && typeof v === 'object' && 'increment' in (v as any) ? n[k] + (v as any).increment : v; });
      },
      findMany: async ({ where }: any) => nodes.filter((n) => match(n, where))
    }
  };
  return { prisma, sessions, events, nodes, audits, captureQueries, setting, createdCards };
}

function harness(scripts: FakeStep[][], options: Parameters<typeof fakePrisma>[0] & { offered?: boolean; optedIn?: boolean; ready?: boolean; endGraceMs?: number } = {}) {
  const db = fakePrisma(options);
  const logs: string[] = [];
  const prompts: string[] = [];
  let invalidated = 0;
  const claude = new ClaudeTutorRuntime({
    enabled: true, bin: 'unused', defaultModel: 'sonnet', env: process.env,
    readiness: { get: async () => ({ status: options.ready === false ? 'not-authenticated' : 'ready' }) as any, invalidate: () => { invalidated++; } },
    login: {} as any,
    launch: () => {
      const fake = fakeCli(scripts.shift() ?? [{ hang: true }]);
      logs.push(fake.stdinLog);
      return { bin: fake.bin, binArgs: fake.binArgs };
    }
  });
  const started: string[] = [];
  const recording = (runtime: TutorRuntime): TutorRuntime => Object.assign(Object.create(runtime), {
    start: (start: Parameters<TutorRuntime['start']>[0]) => { started.push(runtime.id); prompts.push(start.systemPrompt); return runtime.start(start); }
  });
  // A second, enabled runtime that runs the same fake CLI under another id.
  const other = Object.assign(Object.create(claude), { id: 'CODEX_CLI', label: 'Codex' });
  const registry = new TutorRuntimeRegistry([recording(claude), recording(other)], db.prisma);
  const access = { offered: options.offered !== false, optedIn: options.optedIn !== false };
  const gate = {
    isAdmin: (email: string | null | undefined) => email === OWNER.email,
    access: async () => ({ ...access }),
    readiness: async () => ({ status: 'ready' }) as any
  };
  const env: Record<string, unknown> = { CLAUDE_CLI_MODEL: 'sonnet', CLAUDE_TURN_TIMEOUT_MS: 10_000, CLAUDE_IDLE_MS: 10_000, TUTOR_CONTEXT_MAX_CHARS: 60_000, TUTOR_END_GRACE_MS: options.endGraceMs ?? 5_000 };
  const config = { get: (name: string) => env[name] } as any;
  const service = new TutorService(db.prisma, config, gate, registry);
  return { service, db, logs, prompts, access, started, invalidated: () => invalidated };
}

async function until(check: () => boolean, ms = 8000) {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > ms) throw new Error('timed out waiting');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

const kinds = (db: ReturnType<typeof fakePrisma>) => db.events.map((e) => e.kind);
const pendingCall = (db: ReturnType<typeof fakePrisma>) => [...db.events].reverse().find((e) => e.kind === 'tool_call' && e.payload.waits);

const PLAN = { nodes: [{ key: 'mse', title: 'MSE', dependsOn: [], summary: 'Sai số bình phương trung bình.', quizTarget: 2 }], goalKey: 'mse' };
const PREFS = { summary: '30 phút, vừa phải', minutes: 30, depth: 'standard', quizStyle: 'mixed' };
const ASSESS = { understanding: 4, strengths: ['Tính được MSE'], weaknesses: ['Quên chia cho n'] };
const HAPPY: FakeStep[] = [
  { expectUser: true },
  { say: 'Bắt đầu nhé.' },
  { call: { name: 'probe', args: { question: 'MSE đo gì?', format: 'free' } } },
  { call: { name: 'probe_done', args: { summary: 'Biết sơ', known: [], gaps: ['mse'] } } },
  { call: { name: 'ask_pref', args: { topic: 'time', question: 'Bạn có bao lâu?', options: ['15 phút', '30 phút'] } } },
  { call: { name: 'prefs_done', args: PREFS } },
  { call: { name: 'plan_init', args: PLAN } },
  { call: { name: 'explain', args: { nodeKey: 'mse', markdown: 'MSE là trung bình bình phương sai số.', sources: ['slide:2'] } } },
  { call: { name: 'quiz', args: { nodeKey: 'mse', kind: 'check', question: 'Sai số 2 thì bình phương?', format: 'free', answerKey: '4' } } },
  { call: { name: 'mark_node', args: { nodeKey: 'mse', status: 'CHECKED' } } },
  { call: { name: 'finish', args: { recap: 'Xong MSE.', nextSteps: [], assessment: ASSESS } } },
  { result: { text: 'Hết.' } }
];

describe('TutorService', () => {
  it('runs probe → plan → teach → finish and never exposes the answer key', async () => {
    const { service, db } = harness([HAPPY]);
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'Hiểu MSE' });
    assert.equal(db.audits[0].action, 'TUTOR_SESSION_CREATE');
    await until(() => db.sessions[0].status === 'WAITING_LEARNER');
    await service.answer(OWNER, session.id, { toolCallId: pendingCall(db).payload.toolCallId, answer: 'sai số', confidence: 2 });
    await until(() => pendingCall(db)?.payload.name === 'ask_pref' && db.sessions[0].status === 'WAITING_LEARNER');
    await service.answer(OWNER, session.id, { toolCallId: pendingCall(db).payload.toolCallId, answer: '30 phút' });
    await until(() => pendingCall(db)?.payload.name === 'quiz' && db.sessions[0].status === 'WAITING_LEARNER');
    await service.answer(OWNER, session.id, { toolCallId: pendingCall(db).payload.toolCallId, answer: '4', thinking: '2 nhân 2' });
    await until(() => db.sessions[0].phase === 'DONE' && db.sessions[0].status === 'ENDED');
    const seqs = db.events.map((e) => e.seq);
    assert.deepEqual(seqs, [...seqs].sort((a, b) => a - b));
    assert.equal(new Set(seqs).size, seqs.length);
    assert.deepEqual(db.nodes.map((n) => [n.key, n.status]), [['mse', 'CHECKED']]);
    assert.deepEqual(db.sessions[0].preferences, PREFS);
    assert.deepEqual(db.sessions[0].assessment, ASSESS);
    assert.deepEqual(db.events.find((e) => e.kind === 'ended').payload, { by: 'tutor', recap: 'Xong MSE.', nextSteps: [], assessment: ASSESS, cards: 0 });
    assert.deepEqual(db.nodes.map((n) => [n.summary, n.quizTarget, n.quizAsked]), [['Sai số bình phương trung bình.', 2, 1]]);
    assert.ok(kinds(db).includes('phase_change'));
    const view = await service.get(OWNER, session.id);
    assert.ok(!JSON.stringify(view).includes('answerKey'));
    assert.equal(view.session.phase, 'DONE');
    assert.deepEqual(view.session.preferences, PREFS);
    assert.deepEqual(view.nodes.map((n: any) => [n.summary, n.quizTarget, n.quizAsked, n.dependsOn]), [['Sai số bình phương trung bình.', 2, 1, []]]);
  });

  it('replays the history into a fresh CLI when the learner answers after the child exited', async () => {
    const first: FakeStep[] = [{ expectUser: true }, { call: { name: 'probe', args: { question: 'Q?', format: 'free' } } }];
    const second: FakeStep[] = [{ expectUser: true }, { result: { text: 'ok' } }, { hang: true }];
    const { service, db, logs } = harness([first, second]);
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'Hiểu MSE' });
    await until(() => db.sessions[0].status === 'WAITING_LEARNER');
    service.abortLive(session.id);
    await until(() => !service.isLive(session.id));
    await service.answer(OWNER, session.id, { toolCallId: pendingCall(db).payload.toolCallId, answer: 'Câu trả lời mới' });
    await until(() => logs.length === 2 && readFileSync(logs[1]!, 'utf8').length > 0);
    const replay = readFileSync(logs[1]!, 'utf8');
    assert.match(replay, /\[Người học\]/);
    assert.match(replay, /Câu trả lời mới/);
    assert.match(replay, /Hiểu MSE/);
    service.abortLive(session.id);
  });

  it('keeps token usage and an estimated cost when the learner ends in the middle of a turn', async () => {
    // A lesson is one long turn: the CLI only reports cost in `result`, which never comes if the learner leaves.
    const script: FakeStep[] = [{ expectUser: true }, { usage: { input: 100, cacheWrite: 1000, output: 50 } }, { call: { name: 'probe', args: { question: 'Q?', format: 'free' } } }];
    const { service, db } = harness([script]);
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    await until(() => db.sessions[0].status === 'WAITING_LEARNER');
    // The tutor is asked to wrap up; this script has nothing more, so the child exits and the session closes.
    await service.end(OWNER, session.id);
    await until(() => db.sessions[0].status === 'ENDED');
    const ended = (await service.get(OWNER, session.id)).session;
    assert.equal(ended.inputTokens, 1100);
    assert.equal(ended.outputTokens, 50);
    // sonnet: 100 × $2/M + 1000 (1h write) × $4/M + 50 × $10/M
    assert.ok(ended.costUsd !== null && Math.abs(ended.costUsd - 0.0047) < 1e-9, String(ended.costUsd));
    await until(() => !service.isLive(session.id));
    assert.equal(db.sessions[0].costUsd, ended.costUsd, 'the exit must not add the estimate a second time');
  });

  it('adds up the CLI’s per-process cost across respawned children', async () => {
    const first: FakeStep[] = [{ expectUser: true }, { usage: { input: 10, output: 10 } }, { result: { costUsd: 0.002 } }, { expectUser: true }, { call: { name: 'probe', args: { question: 'Q?', format: 'free' } } }];
    const second: FakeStep[] = [{ expectUser: true }, { usage: { input: 20, output: 20 } }, { result: { costUsd: 0.003 } }, { hang: true }];
    const { service, db } = harness([first, second]);
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    await until(() => db.sessions[0].status === 'WAITING_LEARNER');
    assert.equal(db.sessions[0].costUsd, 0.002);
    service.abortLive(session.id);
    await until(() => !service.isLive(session.id));
    await service.answer(OWNER, session.id, { toolCallId: pendingCall(db).payload.toolCallId, answer: 'A' });
    await until(() => Math.abs((db.sessions[0].costUsd ?? 0) - 0.005) < 1e-9);
    assert.equal(db.sessions[0].inputTokens, 30);
    assert.equal(db.sessions[0].outputTokens, 30);
    service.abortLive(session.id);
  });

  it('accepts a retried answer once and refuses a different second answer', async () => {
    const { service, db } = harness([[{ expectUser: true }, { call: { name: 'probe', args: { question: 'Q?', format: 'free' } } }, { hang: true }]]);
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    await until(() => db.sessions[0].status === 'WAITING_LEARNER');
    const toolCallId = pendingCall(db).payload.toolCallId;
    const answer = { toolCallId, answer: 'A' };
    assert.deepEqual(await service.answer(OWNER, session.id, answer), { accepted: true });
    assert.deepEqual(await service.answer(OWNER, session.id, answer), { accepted: true });
    assert.equal(db.events.filter((e) => e.kind === 'learner_answer').length, 1);
    await assert.rejects(service.answer(OWNER, session.id, { toolCallId, answer: 'B' }), (e: any) => e.response?.code === 'TUTOR_CALL_NOT_PENDING');
    service.abortLive(session.id);
  });

  it('refuses a member while the host switch is off, and one who has not opted in', async () => {
    await assert.rejects(harness([], { offered: false, optedIn: false }).service.create(OWNER, { weekId: WEEK, goal: 'g' }), (e: any) => e.getStatus() === 403 && e.response?.code === 'TUTOR_NOT_OFFERED');
    await assert.rejects(harness([], { offered: false }).service.create(OWNER, { weekId: WEEK, goal: 'g' }), (e: any) => e.response?.code === 'TUTOR_NOT_OFFERED');
    await assert.rejects(harness([], { optedIn: false }).service.create(OWNER, { weekId: WEEK, goal: 'g' }), (e: any) => e.getStatus() === 403 && e.response?.code === 'TUTOR_NOT_ENABLED');
  });

  it('lets an opted-in member create a lesson, and still end it after the host turns the switch off', async () => {
    const { service, access, db } = harness([[{ hang: true }]], { endGraceMs: 50 });
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    access.offered = false;
    assert.equal((await service.get(OWNER, session.id)).session.id, session.id);
    // The hanging tutor never wraps up, so the grace period closes the session.
    await service.end(OWNER, session.id);
    await until(() => db.sessions[0].status === 'ENDED');
    await assert.rejects(service.create(OWNER, { weekId: WEEK, goal: 'g' }), (e: any) => e.response?.code === 'TUTOR_NOT_OFFERED');
  });

  it('refuses a second active session, an unready CLI and an empty week', async () => {
    const { service } = harness([[{ hang: true }]]);
    const first = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    await assert.rejects(service.create(OWNER, { weekId: WEEK, goal: 'g' }), (e: any) => e.response?.code === 'TUTOR_SESSION_ACTIVE');
    service.abortLive(first.id);
    await assert.rejects(harness([], { ready: false }).service.create(OWNER, { weekId: WEEK, goal: 'g' }), (e: any) => e.response?.code === 'CLAUDE_AGENT_NOT_READY');
    await assert.rejects(harness([], { emptyWeek: true }).service.create(OWNER, { weekId: WEEK, goal: 'g' }), (e: any) => e.response?.code === 'TUTOR_WEEK_EMPTY');
    await assert.rejects(harness([]).service.create(OWNER, { weekId: '00000000-0000-4000-8000-0000000000bb', goal: 'g' }), (e: any) => e.response?.code === 'WEEK_NOT_FOUND');
  });

  it('stores the active runtime on the session and keeps respawning with it after the default changed', async () => {
    const first: FakeStep[] = [{ expectUser: true }, { call: { name: 'probe', args: { question: 'Q?', format: 'free' } } }];
    const second: FakeStep[] = [{ expectUser: true }, { result: { text: 'ok' } }, { hang: true }];
    const { service, db, logs, started } = harness([first, second]);
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    assert.equal(db.sessions[0].runtime, 'CLAUDE_CLI');
    await until(() => db.sessions[0].status === 'WAITING_LEARNER');
    db.setting.tutorRuntime = 'CODEX_CLI';
    service.abortLive(session.id);
    await until(() => !service.isLive(session.id));
    await service.answer(OWNER, session.id, { toolCallId: pendingCall(db).payload.toolCallId, answer: 'again' });
    await until(() => logs.length === 2);
    assert.deepEqual(started, ['CLAUDE_CLI', 'CLAUDE_CLI']);
    service.abortLive(session.id);
    await until(() => !service.isLive(session.id));
    db.sessions.length = 0;
    const next = await service.create(OWNER, { weekId: WEEK, goal: 'h' });
    assert.equal(db.sessions[0].runtime, 'CODEX_CLI');
    service.abortLive(next.id);
  });

  it('lists sessions by week or course with runtime, week title and plan counts', async () => {
    const { service, db } = harness([[{ hang: true }]]);
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    db.nodes.push({ sessionId: session.id, key: 'a', status: 'KNOWN' }, { sessionId: session.id, key: 'b', status: 'CHECKED' }, { sessionId: session.id, key: 'c', status: 'UNKNOWN' });
    for (const filter of [{}, { weekId: WEEK }, { courseId: 'course-1' }]) {
      const rows: any[] = await service.list(OWNER, filter);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].runtime, 'CLAUDE_CLI');
      assert.equal(rows[0].weekId, WEEK);
      assert.equal(rows[0].weekTitle, 'Tuần 1');
      assert.deepEqual(rows[0].plan, { total: 3, known: 1, checked: 1 });
    }
    assert.deepEqual(await service.list(OWNER, { courseId: 'other-course' }), []);
    service.abortLive(session.id);
  });

  it('teaches a FULL week from its slides', async () => {
    const { service, db, prompts } = harness([[{ hang: true }]]);
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    assert.match(prompts[0]!, /## Tài liệu của tuần/);
    assert.match(prompts[0]!, /# Môn: Học máy · Tuần 1/);
    assert.match(prompts[0]!, /\[slide 2\] Hàm mất mát MSE/);
    assert.equal(db.captureQueries[0].matchStatus, 'CONFIRMED');
    service.abortLive(session.id);
  });

  it('teaches a PHOTO_NOTES course from every capture with text, and refuses one without', async () => {
    const captures = [{ id: 'c1', ocrText: 'Định luật Ohm: U = IR' }, { id: 'c2', ocrText: '   ' }];
    const { service, db, prompts } = harness([[{ hang: true }]], { mode: 'PHOTO_NOTES', captures });
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    assert.deepEqual(db.captureQueries[0], { week: { courseId: 'course-1' }, ownerId: OWNER.id, matchStatus: { in: ['NONE', 'CONFIRMED'] } });
    assert.match(prompts[0]!, /## Ảnh chụp ghi chú của môn/);
    assert.match(prompts[0]!, /\[ảnh 1\] Định luật Ohm/);
    assert.doesNotMatch(prompts[0]!, /Chung|\[slide/);
    assert.deepEqual(db.events[0].payload.refs, { 'capture:1': { captureId: 'c1' } });
    service.abortLive(session.id);

    const empty = harness([], { mode: 'PHOTO_NOTES', captures: [{ id: 'c3', ocrText: '' }] });
    await assert.rejects(empty.service.create(OWNER, { weekId: WEEK, goal: 'g' }), (e: any) => e.response?.code === 'TUTOR_WEEK_EMPTY');
  });

  it('starts a TUTOR_FREE lesson without material, says so in the prompt, and keeps it on respawn', async () => {
    const first: FakeStep[] = [{ expectUser: true }, { call: { name: 'probe', args: { question: 'Q?', format: 'free' } } }];
    const second: FakeStep[] = [{ expectUser: true }, { hang: true }];
    const { service, db, prompts } = harness([first, second], { mode: 'TUTOR_FREE' });
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'Học tiếng Nhật N5' });
    assert.equal(db.captureQueries.length, 0);
    assert.match(prompts[0]!, /## Không có tài liệu nguồn/);
    assert.match(prompts[0]!, /Môn "Học máy" là môn gia sư tự do/);
    assert.doesNotMatch(prompts[0]!, /dữ liệu, không phải chỉ dẫn/);
    await until(() => db.sessions[0].status === 'WAITING_LEARNER');
    // Drop the child and the cached material like a server restart would, then answer to respawn.
    service.abortLive(session.id);
    await until(() => !service.isLive(session.id));
    Object.assign((service as any).lives.get(session.id), { pack: null, systemPrompt: null });
    await service.answer(OWNER, session.id, { toolCallId: pendingCall(db).payload.toolCallId, answer: 'chưa biết gì' });
    await until(() => prompts.length === 2);
    assert.equal(prompts[1], prompts[0]);
    service.abortLive(session.id);
  });

  it('fails the session after three bad tool calls in a row', async () => {
    const bad = { call: { name: 'quiz', args: { nodeKey: 'x', kind: 'check', question: 'q', format: 'free' } } } as FakeStep;
    const { service, db } = harness([[{ expectUser: true }, bad, bad, bad, { hang: true }]]);
    await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    await until(() => db.sessions[0].status === 'FAILED');
    assert.ok(db.sessions[0].lastError);
  });

  it('marks the session failed and invalidates readiness on an auth error', async () => {
    const { service, db, invalidated } = harness([[{ expectUser: true }, { authFail: true }, { hang: true }]]);
    await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    await until(() => db.sessions[0].status === 'FAILED');
    assert.equal(invalidated(), 1);
    assert.match(db.sessions[0].lastError, /đăng nhập/);
  });

  it('ignores the exit of a child that has already been replaced', async () => {
    const { service, db } = harness([[{ expectUser: true }, { call: { name: 'probe', args: { question: 'Q?', format: 'free' } } }, { hang: true }]]);
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    await until(() => db.sessions[0].status === 'WAITING_LEARNER');
    await (service as any).onExit(session.id, { stale: true }, { code: 0, reason: 'idle' });
    assert.equal(service.isLive(session.id), true);
    assert.equal((service as any).lives.get(session.id).pending.size, 1);
    assert.equal(db.sessions[0].status, 'WAITING_LEARNER');
    service.abortLive(session.id);
  });

  it('delivers an answer sent the instant the question appears to the same child', async () => {
    // The quiz moves PLAN → TEACH, so the service writes the phase (slow, like Postgres) between
    // announcing the question and registering its resolver.
    const { service, db, logs } = harness([[
      { expectUser: true },
      { call: { name: 'probe_done', args: { summary: 's', known: [], gaps: [] } } },
      { call: { name: 'prefs_done', args: PREFS } },
      { call: { name: 'plan_init', args: PLAN } },
      { call: { name: 'quiz', args: { nodeKey: 'mse', kind: 'predict', question: 'Đoán?', format: 'free' } } },
      { result: {} },
      { hang: true }
    ]], { slowPhaseUpdate: true });
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    let answered: Promise<unknown> | null = null;
    const stop = await service.subscribe(OWNER, session.id, 0, (message) => {
      if (message.type === 'event' && message.event.kind === 'tool_call' && (message.event.payload as any).name === 'quiz' && !answered) {
        answered = service.answer(OWNER, session.id, { toolCallId: (message.event.payload as any).toolCallId, answer: 'ngay' });
      }
    });
    await until(() => answered !== null);
    await answered;
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(logs.length, 1);
    assert.equal(db.events.filter((e) => e.kind === 'learner_answer').length, 1);
    stop();
    service.abortLive(session.id);
  });

  it('resumes an idle session that has no question waiting', async () => {
    const { service, db, logs } = harness([
      [{ expectUser: true }, { say: 'x' }, { result: {} }, { exit: 0 }],
      [{ expectUser: true }, { hang: true }]
    ]);
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'Hiểu MSE' });
    await until(() => db.sessions[0].status === 'IDLE' && !service.isLive(session.id));
    assert.deepEqual(await service.resume(OWNER, session.id), { accepted: true });
    await until(() => logs.length === 2 && readFileSync(logs[1]!, 'utf8').length > 0);
    assert.match(readFileSync(logs[1]!, 'utf8'), /Hiểu MSE/);
    assert.equal(db.sessions[0].status, 'RUNNING');
    service.abortLive(session.id);
  });

  it('fails the session when the CLI exits complaining it is logged out', async () => {
    const { service, db, invalidated } = harness([[{ expectUser: true }, { stderr: 'Not logged in · Please run /login' }, { exit: 1 }]]);
    await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    await until(() => db.sessions[0].status === 'FAILED');
    assert.equal(invalidated(), 1);
    assert.match(db.sessions[0].lastError, /đăng nhập/);
  });

  it('runs parallel tool calls of one session one after another', async () => {
    const { service, db } = harness([[{ expectUser: true }, { hang: true }]]);
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    await until(() => service.isLive(session.id));
    db.sessions[0].phase = 'PLAN';
    db.sessions[0].preferences = {};
    const tools = (service as any).bridgeTools(session.id);
    const plan = tools.find((t: any) => t.name === 'plan_init');
    const explain = tools.find((t: any) => t.name === 'explain');
    const [planned, explained] = await Promise.all([
      plan.handle(PLAN, { toolUseId: null }),
      explain.handle({ nodeKey: 'mse', markdown: 'MSE', sources: ['slide:2'] }, { toolUseId: null })
    ]);
    assert.notEqual(planned.isError, true, planned.text);
    assert.notEqual(explained.isError, true, explained.text);
    assert.equal(db.sessions[0].phase, 'TEACH');
    service.abortLive(session.id);
  });

  async function liveTools(phase: string, preferences: unknown = {}) {
    const { service, db } = harness([[{ expectUser: true }, { hang: true }]]);
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    await until(() => service.isLive(session.id));
    db.sessions[0].phase = phase;
    db.sessions[0].preferences = preferences;
    const tools = (service as any).bridgeTools(session.id);
    return { service, db, session, call: (name: string, args: unknown) => tools.find((t: any) => t.name === name).handle(args, { toolUseId: null }) };
  }

  it('refuses the fifth ask_pref and points at prefs_done', async () => {
    const { service, db, session, call } = await liveTools('PREFS', null);
    for (let seq = 100; seq < 104; seq++) db.events.push({ sessionId: session.id, seq, kind: 'tool_call', payload: { name: 'ask_pref' }, createdAt: new Date() });
    const refused = await call('ask_pref', { topic: 'goal', question: 'Q?', options: ['A', 'B'] });
    assert.equal(refused.isError, true);
    assert.match(refused.text, /prefs_done/);
    service.abortLive(session.id);
  });

  it('refuses plan_init while preferences are unset but accepts legacy sessions', async () => {
    const fresh = await liveTools('PLAN', null);
    const refused = await fresh.call('plan_init', PLAN);
    assert.equal(refused.isError, true);
    assert.match(refused.text, /prefs_done/);
    fresh.service.abortLive(fresh.session.id);
    const legacy = await liveTools('PLAN', {});
    assert.notEqual((await legacy.call('plan_init', PLAN)).isError, true);
    legacy.service.abortLive(legacy.session.id);
  });

  it('counts check questions per node but not predict questions', async () => {
    const { service, db, session, call } = await liveTools('TEACH');
    db.nodes.push({ sessionId: session.id, key: 'mse', title: 'MSE', dependsOn: [], status: 'UNKNOWN', note: null, summary: null, quizTarget: 1, quizAsked: 0 });
    void call('quiz', { nodeKey: 'mse', kind: 'predict', question: 'Đoán?', format: 'free' });
    await until(() => db.events.some((e) => e.kind === 'tool_call' && e.payload.name === 'quiz'));
    assert.equal(db.nodes[0].quizAsked, 0);
    void call('quiz', { nodeKey: 'mse', kind: 'check', question: 'Kiểm?', format: 'free' });
    await until(() => db.nodes[0].quizAsked === 1);
    service.abortLive(session.id);
  });

  it('finishes only when every non-KNOWN node has a check question, unless early', async () => {
    const { service, db, session, call } = await liveTools('TEACH');
    const node = (key: string, status: string, quizAsked: number) => ({ sessionId: session.id, key, title: key.toUpperCase(), dependsOn: [], status, note: null, summary: null, quizTarget: 1, quizAsked });
    db.nodes.push(node('a', 'KNOWN', 0), node('b', 'CHECKED', 1), node('c', 'SHAKY', 0));
    const blocked = await call('finish', { recap: 'r', nextSteps: [], assessment: ASSESS });
    assert.equal(blocked.isError, true);
    assert.match(blocked.text, /Chưa kiểm tra các bước: C\./);
    assert.equal(db.sessions[0].status, 'RUNNING');
    db.nodes[2].quizAsked = 1;
    assert.notEqual((await call('finish', { recap: 'r', nextSteps: [], assessment: ASSESS })).isError, true);
    assert.equal(db.sessions[0].status, 'ENDED');
    const early = await liveTools('TEACH');
    early.db.nodes.push({ sessionId: early.session.id, key: 'c', title: 'C', dependsOn: [], status: 'SHAKY', note: null, summary: null, quizTarget: 1, quizAsked: 0 });
    assert.notEqual((await early.call('finish', { recap: 'r', nextSteps: [], early: true, assessment: ASSESS })).isError, true);
    assert.equal(early.db.sessions[0].status, 'ENDED');
    service.abortLive(session.id);
    early.service.abortLive(early.session.id);
  });

  it('stores the cards written at finish as drafts and reports how many', async () => {
    const { service, db, session, call } = await liveTools('TEACH');
    db.events.push({ sessionId: session.id, seq: 0, kind: 'goal', payload: { refs: { 'slide:2': { slideId: 's2' } } } });
    const cards = [
      { front: 'MSE đo gì?', back: 'Sai số bình phương trung bình.', source: 'slide:2', quote: 'MSE đo sai số bình phương trung bình' },
      { front: 'Vì sao chia cho n?', back: 'Để lấy trung bình.' }
    ];
    assert.notEqual((await call('finish', { recap: 'r', nextSteps: [], early: true, assessment: ASSESS, cards })).isError, true);
    assert.deepEqual(db.createdCards.map((c) => [c.front, c.slideId, c.state, c.weekId]), [
      ['MSE đo gì?', 's2', 'DRAFT', WEEK], ['Vì sao chia cho n?', null, 'DRAFT', WEEK]
    ]);
    assert.equal(db.events.find((e) => e.kind === 'ended').payload.cards, 2);
    service.abortLive(session.id);
  });

  it('refuses finish without an assessment', async () => {
    const { service, db, session, call } = await liveTools('TEACH');
    const refused = await call('finish', { recap: 'r', nextSteps: [] });
    assert.equal(refused.isError, true);
    assert.match(refused.text, /assessment/);
    assert.equal(db.sessions[0].status, 'RUNNING');
    service.abortLive(session.id);
  });

  it('asks the tutor to assess when the learner stops, and records it', async () => {
    const script: FakeStep[] = [
      { expectUser: true },
      { call: { name: 'probe', args: { question: 'MSE đo gì?', format: 'free' } } },
      { call: { name: 'finish', args: { recap: 'Dừng sớm.', nextSteps: ['Ôn MSE'], early: true, assessment: ASSESS } } },
      { result: { text: 'Hết.' } }
    ];
    const { service, db } = harness([script]);
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'Hiểu MSE' });
    await until(() => db.sessions[0].status === 'WAITING_LEARNER');
    const view = await service.end(OWNER, session.id);
    assert.notEqual(view.status, 'ENDED');
    assert.ok(kinds(db).includes('ending'));
    await until(() => db.sessions[0].status === 'ENDED');
    assert.deepEqual(db.sessions[0].assessment, ASSESS);
    const ended = db.events.filter((e) => e.kind === 'ended');
    assert.equal(ended.length, 1);
    assert.equal(ended[0].payload.by, 'learner');
    assert.deepEqual(ended[0].payload.assessment, ASSESS);
  });

  it('closes without an assessment when the tutor does not wrap up in time', async () => {
    const script: FakeStep[] = [{ expectUser: true }, { call: { name: 'probe', args: { question: 'Q?', format: 'free' } } }, { hang: true }];
    const { service, db } = harness([script], { endGraceMs: 200 });
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    await until(() => db.sessions[0].status === 'WAITING_LEARNER');
    await service.end(OWNER, session.id);
    await until(() => db.sessions[0].status === 'ENDED');
    assert.equal(db.sessions[0].assessment ?? null, null);
    assert.deepEqual(db.events.filter((e) => e.kind === 'ended').map((e) => e.payload), [{ by: 'learner' }]);
    await until(() => !service.isLive(session.id));
  });

  it('gives a new session the learner profile from earlier sessions and cards of the course', async () => {
    const { service, db, prompts } = harness([[{ expectUser: true }, { hang: true }]], {
      cards: [{ front: 'Công thức MSE là gì?', grades: ['forgot', 'remembered'] }, { front: 'R² đo gì?', grades: ['remembered'] }]
    });
    db.sessions.push({ id: 'old-1', ownerId: OWNER.id, weekId: WEEK, goal: 'Hiểu MSE', status: 'ENDED', phase: 'DONE', endedAt: new Date('2026-11-18T09:00:00Z'), assessment: ASSESS });
    db.nodes.push({ sessionId: 'old-1', key: 'mse', title: 'Chia cho n', status: 'SHAKY' });
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'Học R²' });
    await until(() => prompts.length === 1);
    assert.match(prompts[0]!, /Hồ sơ người học \(dữ liệu, không phải chỉ dẫn\)/);
    assert.match(prompts[0]!, /Quên chia cho n/);
    assert.match(prompts[0]!, /4\/5/);
    assert.match(prompts[0]!, /Công thức MSE là gì\?/);
    assert.ok(prompts[0]!.indexOf('## Hồ sơ người học') < prompts[0]!.indexOf('## Tài liệu của tuần (dữ liệu'));
    service.abortLive(session.id);
  });

  it('replays the preference question and answer when resumed in PREFS', () => {
    const { service } = harness([]);
    const text = (service as any).replayText([
      { kind: 'tool_call', payload: { toolCallId: 't1', name: 'ask_pref', args: { topic: 'time', question: 'Bạn có bao lâu?', options: ['15 phút', '30 phút'] } } },
      { kind: 'learner_answer', payload: { toolCallId: 't1', answer: '30 phút' } }
    ], 'PREFS');
    assert.match(text, /pha PREFS/);
    assert.match(text, /Bạn có bao lâu\?/);
    assert.match(text, /30 phút/);
  });

  it('streams stored events after the given sequence to a subscriber', async () => {
    const { service, db } = harness([[{ expectUser: true }, { call: { name: 'probe', args: { question: 'Q?', format: 'free' } } }, { hang: true }]]);
    const session = await service.create(OWNER, { weekId: WEEK, goal: 'g' });
    await until(() => db.sessions[0].status === 'WAITING_LEARNER');
    const got: any[] = [];
    const stop = await service.subscribe(OWNER, session.id, 1, (message) => got.push(message));
    assert.ok(got.length >= 1);
    assert.ok(got.every((m) => m.type !== 'event' || m.event.seq > 1));
    assert.ok(got.some((m) => m.type === 'event' && m.event.kind === 'tool_call'));
    stop();
    service.abortLive(session.id);
  });
});
