import { HttpStatus, Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Course, TutorPhase, TutorSession, TutorStatus, Week } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { CLAUDE_AGENT_GATE, type ClaudeAgentGate } from '../ai/claude-cli/claude-agent.module';
import { AUTH_FAILURE_TEXT, type CliEvent } from '../ai/claude-cli/events';
import type { BridgeTool } from '../ai/claude-cli/mcp-bridge';
import { estimateCostUsd } from '../ai/claude-cli/pricing';
import type { ExitInfo } from '../ai/claude-cli/process';
import { TutorRuntimeRegistry } from '../ai/tutor-runtime/registry';
import type { TutorRuntime, TutorRuntimeProcess } from '../ai/tutor-runtime/types';
import { DomainException } from '../common/domain.exception';
import type { Environment } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { buildContextPack, type ContextPack } from './context-pack';
import { loadLearnerProfile, renderLearnerProfile } from './learner-profile';
import { nextPhase } from './phases';
import { validatePlan } from './plan-graph';
import { loadSystemPrompt } from './prompts';
import { publicView, TUTOR_TOOLS, type TutorTool } from './tool-schemas';
import { writeTutorCards } from './tutor-cards';

export interface TutorActor { id: string; email: string }
export interface TutorAnswer { toolCallId: string; answer: string; confidence?: number; thinking?: string }
export interface PublicEvent { seq: number; kind: string; payload: unknown; createdAt?: Date }
export type TutorStreamMessage = { type: 'event'; event: PublicEvent } | { type: 'delta'; text: string };

type Listener = (message: TutorStreamMessage) => void;

interface Live {
  process: TutorRuntimeProcess | null;
  pending: Map<string, (text: string) => void>;
  listeners: Set<Listener>;
  appendChain: Promise<unknown>;
  cliChain: Promise<unknown>;
  toolChain: Promise<unknown>;
  nextSeq: number;
  toolErrors: number;
  nudges: number;
  pack: ContextPack | null;
  /** Built with `pack` from the course mode, so a respawned child gets the same instructions. */
  systemPrompt: string | null;
  /** Session cost before the current child: the CLI's total_cost_usd only covers its own process. */
  costBase: number;
  /** List-price estimate of usage the current child has not priced in a `result` yet. */
  unbilledUsd: number;
  /**
   * Set while a learner-ended session waits for the tutor's closing `finish`; the timer closes it without one.
   * shortcut: held in memory, so a server restart drops it and the session stays open until ended again; persist it if that bites.
   */
  ending: NodeJS.Timeout | null;
}

const ACTIVE: TutorStatus[] = ['RUNNING', 'WAITING_LEARNER'];
const CLOSED: TutorStatus[] = ['ENDED', 'FAILED'];
const MAX_TOOL_ERRORS = 3;
const MAX_ASK_PREF = 4;
const MAX_NUDGES = 2;
const nudgeText = (prefix: string) => `(Hệ thống) Người học chỉ thấy nội dung qua các công cụ ${prefix}*. Hãy tiếp tục buổi học bằng công cụ phù hợp.`;
const STOP_TEXT = '(Hệ thống) Người học dừng buổi học. Gọi ngay finish với early: true, phần tổng kết ngắn và assessment cho phần đã học; không hỏi thêm.';

/** Probe → Plan → Teach sessions driven by a server-side CLI runtime (Claude, ...); the event log in Postgres is the source of truth. */
@Injectable()
export class TutorService implements OnModuleDestroy {
  private readonly logger = new Logger(TutorService.name);
  private readonly lives = new Map<string, Live>();
  private readonly answerLocks = new Map<string, Promise<unknown>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Environment, true>,
    @Inject(CLAUDE_AGENT_GATE) private readonly gate: ClaudeAgentGate,
    private readonly runtimes: TutorRuntimeRegistry
  ) {}

  onModuleDestroy(): void {
    for (const id of this.lives.keys()) this.abortLive(id);
  }

  async create(actor: TutorActor, input: { weekId: string; goal: string }) {
    const runtime = await this.runtimes.active();
    await this.assertAccess(actor, runtime);
    const readiness = await runtime.readiness();
    if (readiness.status !== 'ready') {
      throw new DomainException(HttpStatus.CONFLICT, runtime.id === 'CLAUDE_CLI' ? 'CLAUDE_AGENT_NOT_READY' : 'TUTOR_RUNTIME_NOT_READY', readiness.message ?? `${runtime.label} trên server chưa sẵn sàng.`);
    }
    const active = await this.prisma.tutorSession.findFirst({ where: { ownerId: actor.id, status: { in: ACTIVE } } });
    if (active) {
      if (this.isLive(active.id)) {
        throw new DomainException(HttpStatus.CONFLICT, 'TUTOR_SESSION_ACTIVE', 'Đang có một buổi học chưa kết thúc.');
      }
      // Left over from a restart: its child is gone, an answer can still resume it later.
      await this.prisma.tutorSession.update({ where: { id: active.id }, data: { status: 'IDLE' } });
    }
    const week = await this.prisma.week.findFirst({ where: { id: input.weekId, course: { ownerId: actor.id } }, include: { course: true } });
    if (!week) throw new DomainException(HttpStatus.NOT_FOUND, 'WEEK_NOT_FOUND', 'Không tìm thấy tuần học.');
    const { pack, refs, systemPrompt } = await this.buildPack(actor.id, week);
    // TUTOR_FREE teaches from the goal alone; the other modes need material to cite.
    if (!pack.text && week.course.mode !== 'TUTOR_FREE') {
      throw new DomainException(HttpStatus.UNPROCESSABLE_ENTITY, 'TUTOR_WEEK_EMPTY', week.course.mode === 'PHOTO_NOTES'
        ? 'Môn này chưa có ảnh chụp nào có chữ.'
        : `${week.course.organization === 'CHAPTER' ? 'Chương' : 'Tuần'} này chưa có slide hay ảnh chụp đã xác nhận.`);
    }

    const stored = await this.prisma.userAiProvider.findUnique({ where: { ownerId: actor.id } });
    const model = runtime.id === 'CLAUDE_CLI' && stored?.provider === 'CLAUDE_AGENT' ? stored.model : runtime.defaultModel();
    const session = await this.prisma.tutorSession.create({ data: { ownerId: actor.id, weekId: week.id, goal: input.goal.trim(), model, runtime: runtime.id } });
    await this.prisma.auditLog.create({ data: { actorId: actor.id, action: 'TUTOR_SESSION_CREATE', resourceType: 'TutorSession', resourceId: session.id } });

    const live = await this.ensureLive(session.id);
    live.pack = pack;
    live.systemPrompt = systemPrompt;
    await this.append(session.id, 'goal', { goal: session.goal, refs, truncated: pack.truncated });
    await this.spawn(session, `Mục tiêu của người học: ${session.goal}`);
    return this.sessionView(session);
  }

  /** The caller's sessions, newest first; narrowed to one week, or to every week of a course (`courseId`). */
  async list(actor: TutorActor, filter: { weekId?: string; courseId?: string } = {}) {
    const rows = await this.prisma.tutorSession.findMany({
      where: { ownerId: actor.id, ...(filter.weekId ? { weekId: filter.weekId } : filter.courseId ? { week: { courseId: filter.courseId } } : {}) },
      orderBy: { createdAt: 'desc' },
      include: { week: { select: { title: true } }, nodes: { select: { status: true } } }
    });
    return rows.map((row) => ({
      ...this.sessionView(row),
      weekTitle: row.week.title,
      plan: { total: row.nodes.length, known: row.nodes.filter((n) => n.status === 'KNOWN').length, checked: row.nodes.filter((n) => n.status === 'CHECKED').length }
    }));
  }

  async get(actor: TutorActor, sessionId: string) {
    const session = await this.owned(actor, sessionId);
    const [nodes, latest] = await Promise.all([
      this.prisma.tutorPlanNode.findMany({ where: { sessionId } }),
      this.prisma.tutorEvent.findMany({ where: { sessionId }, orderBy: { seq: 'desc' }, take: 200 })
    ]);
    return {
      session: this.sessionView(session),
      nodes: nodes.map((n) => ({ key: n.key, title: n.title, dependsOn: n.dependsOn, status: n.status, note: n.note, summary: n.summary, quizTarget: n.quizTarget, quizAsked: n.quizAsked })),
      events: latest.reverse().map((e) => this.publicEvent(e.seq, e.kind, e.payload, e.createdAt))
    };
  }

  async answer(actor: TutorActor, sessionId: string, input: TutorAnswer): Promise<{ accepted: true }> {
    const previous = this.answerLocks.get(sessionId) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(() => this.answerLocked(actor, sessionId, input));
    this.answerLocks.set(sessionId, run);
    return run;
  }

  /**
   * A running tutor is first asked to wrap up with an assessment (answering the open question, if any);
   * the session closes when `finish` arrives, the child exits, or TUTOR_END_GRACE_MS passes.
   */
  async end(actor: TutorActor, sessionId: string) {
    const session = await this.owned(actor, sessionId);
    if (!CLOSED.includes(session.status)) {
      const live = this.lives.get(sessionId);
      if (live?.process?.alive) {
        if (!live.ending) {
          live.ending = setTimeout(() => void this.closeByLearner(sessionId), this.config.get('TUTOR_END_GRACE_MS', { infer: true }));
          live.ending.unref();
          await this.append(sessionId, 'ending', {});
          const [open] = live.pending.entries();
          if (open) {
            live.pending.delete(open[0]);
            await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { status: 'RUNNING' } });
            open[1](STOP_TEXT);
          } else {
            live.process.sendUser(STOP_TEXT);
          }
        }
      } else {
        await this.closeByLearner(sessionId);
      }
    }
    return this.sessionView(await this.owned(actor, sessionId));
  }

  /** Ends a session the learner stopped, without the tutor's assessment. */
  private async closeByLearner(sessionId: string): Promise<void> {
    const live = this.lives.get(sessionId);
    if (live?.ending) clearTimeout(live.ending);
    if (live) live.ending = null;
    const session = await this.prisma.tutorSession.findFirst({ where: { id: sessionId } });
    if (!session || CLOSED.includes(session.status)) return;
    this.abortLive(sessionId);
    // A lesson is usually one long turn, so ending it often leaves usage the CLI never priced.
    if (live) await this.settleUnbilled(sessionId, live);
    await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { status: 'ENDED', endedAt: new Date() } });
    await this.append(sessionId, 'ended', { by: 'learner' });
  }

  /** Continues a session whose child is gone and that has no question waiting (after an error, timeout or restart). */
  async resume(actor: TutorActor, sessionId: string): Promise<{ accepted: true }> {
    const previous = this.answerLocks.get(sessionId) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(async () => {
      const session = await this.owned(actor, sessionId);
      if (CLOSED.includes(session.status)) throw new DomainException(HttpStatus.CONFLICT, 'TUTOR_SESSION_CLOSED', 'Buổi học đã kết thúc.');
      if (this.isLive(sessionId)) return { accepted: true as const };
      await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { status: 'RUNNING' } });
      await this.respawn(session);
      return { accepted: true as const };
    });
    this.answerLocks.set(sessionId, run);
    return run;
  }

  /** Sends stored events after `afterSeq`, then live ones; returns the unsubscribe function. */
  async subscribe(actor: TutorActor, sessionId: string, afterSeq: number, send: Listener): Promise<() => void> {
    await this.owned(actor, sessionId);
    const live = await this.ensureLive(sessionId);
    let lastSent = afterSeq;
    const buffered: TutorStreamMessage[] = [];
    let replaying = true;
    const listener: Listener = (message) => {
      if (replaying) buffered.push(message);
      else if (message.type === 'delta' || message.event.seq > lastSent) {
        if (message.type === 'event') lastSent = message.event.seq;
        send(message);
      }
    };
    live.listeners.add(listener);
    const stored = await this.prisma.tutorEvent.findMany({ where: { sessionId, seq: { gt: afterSeq } }, orderBy: { seq: 'asc' } });
    for (const e of stored) {
      send({ type: 'event', event: this.publicEvent(e.seq, e.kind, e.payload, e.createdAt) });
      lastSent = e.seq;
    }
    replaying = false;
    for (const message of buffered) listener(message);
    return () => live.listeners.delete(listener);
  }

  isLive(sessionId: string): boolean {
    return this.lives.get(sessionId)?.process?.alive === true;
  }

  abortLive(sessionId: string): void {
    this.lives.get(sessionId)?.process?.abort();
  }

  private async answerLocked(actor: TutorActor, sessionId: string, input: TutorAnswer): Promise<{ accepted: true }> {
    const session = await this.owned(actor, sessionId);
    if (CLOSED.includes(session.status)) throw new DomainException(HttpStatus.CONFLICT, 'TUTOR_SESSION_CLOSED', 'Buổi học đã kết thúc.');
    const events = await this.prisma.tutorEvent.findMany({ where: { sessionId }, orderBy: { seq: 'asc' } });
    const call = events.find((e) => e.kind === 'tool_call' && (e.payload as any).toolCallId === input.toolCallId && (e.payload as any).waits);
    if (!call) throw new DomainException(HttpStatus.CONFLICT, 'TUTOR_CALL_NOT_PENDING', 'Câu hỏi này không chờ trả lời.');
    const payload = { toolCallId: input.toolCallId, answer: input.answer.trim(), confidence: input.confidence ?? null, thinking: input.thinking?.trim() || null };
    const prior = events.find((e) => e.kind === 'learner_answer' && (e.payload as any).toolCallId === input.toolCallId);
    if (prior) {
      const same = JSON.stringify(prior.payload) === JSON.stringify(payload);
      if (same) return { accepted: true };
      throw new DomainException(HttpStatus.CONFLICT, 'TUTOR_CALL_NOT_PENDING', 'Câu hỏi này đã được trả lời.');
    }
    await this.append(sessionId, 'learner_answer', payload);
    await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { status: 'RUNNING' } });
    const live = await this.ensureLive(sessionId);
    const resolve = live.pending.get(input.toolCallId);
    const text = JSON.stringify({ answer: payload.answer, confidence: payload.confidence, thinking: payload.thinking });
    if (resolve && live.process?.alive) {
      live.pending.delete(input.toolCallId);
      resolve(text);
    } else if (live.process?.alive) {
      // The child is running but no longer holds this call open: hand it the answer as a message.
      live.process.sendUser(`[Người học trả lời câu hỏi ${input.toolCallId}] ${text}`);
    } else {
      await this.respawn(session);
    }
    return { accepted: true };
  }

  /** A fresh child after the previous one exited: the whole event log is replayed as labelled text. */
  private async respawn(session: TutorSession): Promise<void> {
    const live = await this.ensureLive(session.id);
    if (!live.pack || live.systemPrompt === null) {
      const week = await this.prisma.week.findFirst({ where: { id: session.weekId, course: { ownerId: session.ownerId } }, include: { course: true } });
      if (!week) return this.fail(session.id, 'Tuần hoặc chương của buổi học không còn tồn tại.');
      // Same material and prompt as create(); an empty pack is not re-checked so a started lesson can go on.
      const { pack, systemPrompt } = await this.buildPack(session.ownerId, week);
      live.pack = pack;
      live.systemPrompt = systemPrompt;
    }
    const events = await this.prisma.tutorEvent.findMany({ where: { sessionId: session.id }, orderBy: { seq: 'asc' } });
    const current = await this.prisma.tutorSession.findFirst({ where: { id: session.id } });
    live.nudges = 0;
    await this.spawn(current ?? session, this.replayText(events, current?.phase ?? session.phase));
  }

  private replayText(events: { kind: string; payload: unknown }[], phase: TutorPhase): string {
    const lines = [
      `(Hệ thống) Tiến trình trước đã dừng; buổi học tiếp tục ở pha ${phase}. Dưới đây là diễn biến trước đó.`,
      'Tiếp tục từ chỗ dừng: dùng câu trả lời mới nhất của người học, không hỏi lại câu đã có câu trả lời.',
      ''
    ];
    for (const event of events) {
      const p = event.payload as any;
      if (event.kind === 'goal') lines.push(`[Mục tiêu] ${p.goal}`);
      else if (event.kind === 'assistant_text') lines.push(`[Gia sư] ${p.text}`);
      else if (event.kind === 'tool_call') lines.push(`[Công cụ ${p.name}] (${p.toolCallId}) ${JSON.stringify(p.args)}`);
      else if (event.kind === 'tool_result' && p.ok === false) lines.push(`[Lỗi công cụ] ${p.error}`);
      else if (event.kind === 'learner_answer') lines.push(`[Người học] (${p.toolCallId}) ${JSON.stringify({ answer: p.answer, confidence: p.confidence, thinking: p.thinking })}`);
      else if (event.kind === 'phase_change') lines.push(`[Chuyển pha] ${p.from} → ${p.to}`);
    }
    return lines.join('\n');
  }

  private async spawn(session: TutorSession, opener: string): Promise<void> {
    const live = await this.ensureLive(session.id);
    const owner: { child: TutorRuntimeProcess | null } = { child: null };
    const stored = await this.prisma.tutorSession.findFirst({ where: { id: session.id } });
    live.costBase = stored?.costUsd === null || stored?.costUsd === undefined ? 0 : Number(stored.costUsd);
    live.unbilledUsd = 0;
    // A session keeps the runtime it started with, whatever the host's default is now.
    const runtime = this.runtimes.get(session.runtime);
    if (!runtime) return this.fail(session.id, `Runtime ${session.runtime} không còn được hỗ trợ trên server này.`);
    try {
      const child = await runtime.start({
        model: session.model,
        systemPrompt: live.systemPrompt ?? loadSystemPrompt(live.pack?.text ?? ''),
        tools: this.bridgeTools(session.id),
        turnTimeoutMs: this.config.get('CLAUDE_TURN_TIMEOUT_MS', { infer: true }),
        idleMs: this.config.get('CLAUDE_IDLE_MS', { infer: true }),
        onEvent: (event) => this.queueCli(session.id, () => this.onCliEvent(session.id, event)),
        onExit: (info) => this.queueCli(session.id, () => this.onExit(session.id, owner.child, info))
      });
      owner.child = child;
      live.process = child;
      child.sendUser(opener);
    } catch (error) {
      await this.fail(session.id, `Không chạy được ${runtime.label}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private bridgeTools(sessionId: string): BridgeTool[] {
    return TUTOR_TOOLS.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.jsonSchema,
      handle: (args, meta) => this.handleTool(sessionId, tool, args, meta.toolUseId)
    }));
  }

  /** Tool calls of one session are prepared one at a time; only the wait for the learner runs outside the queue. */
  private async handleTool(sessionId: string, tool: TutorTool, args: unknown, toolUseId: string | null): Promise<{ text: string; isError?: boolean }> {
    const live = await this.ensureLive(sessionId);
    const prepared = live.toolChain.catch(() => undefined).then(() => this.prepareTool(sessionId, tool, args, toolUseId));
    live.toolChain = prepared;
    const outcome = await prepared;
    return 'wait' in outcome ? { text: await outcome.wait } : outcome;
  }

  private async prepareTool(sessionId: string, tool: TutorTool, args: unknown, toolUseId: string | null): Promise<{ text: string; isError?: boolean } | { wait: Promise<string> }> {
    const live = await this.ensureLive(sessionId);
    const session = await this.prisma.tutorSession.findFirst({ where: { id: sessionId } });
    if (!session || CLOSED.includes(session.status)) return { text: 'Buổi học đã kết thúc.', isError: true };
    const parsed = tool.parse(args);
    if (!parsed.ok) return this.toolError(sessionId, `${tool.name}: ${parsed.error}`);
    const value = parsed.value;
    const nodes = await this.prisma.tutorPlanNode.findMany({ where: { sessionId } });
    const step = nextPhase(session.phase, tool.name, value, new Set(nodes.map((n) => n.key)));
    if (step.error) return this.toolError(sessionId, step.error);

    if (tool.name === 'ask_pref') {
      const calls = await this.prisma.tutorEvent.findMany({ where: { sessionId, kind: 'tool_call' }, select: { payload: true } });
      if (calls.filter((e) => (e.payload as { name?: string } | null)?.name === 'ask_pref').length >= MAX_ASK_PREF) return this.toolError(sessionId, `Đã hỏi tối đa ${MAX_ASK_PREF} câu về điều kiện học. Gọi prefs_done để tiếp tục.`);
    }
    if (tool.name === 'prefs_done') {
      await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { preferences: value } });
    }
    if (tool.name === 'plan_init') {
      if (session.preferences === null) return this.toolError(sessionId, 'Chưa có điều kiện học: gọi prefs_done trước khi lập kế hoạch.');
      const problem = validatePlan(value.nodes, value.goalKey);
      if (problem) return this.toolError(sessionId, problem);
      await this.prisma.tutorPlanNode.deleteMany({ where: { sessionId } });
      await this.prisma.tutorPlanNode.createMany({ data: value.nodes.map((n: any) => ({ sessionId, key: n.key, title: n.title, dependsOn: n.dependsOn, summary: n.summary ?? null, quizTarget: n.quizTarget ?? 1 })) });
    }
    if (tool.name === 'quiz' && value.kind === 'check') {
      await this.prisma.tutorPlanNode.updateMany({ where: { sessionId, key: value.nodeKey }, data: { quizAsked: { increment: 1 } } });
    }
    if (tool.name === 'finish' && !value.early) {
      const untested = nodes.filter((n) => n.status !== 'KNOWN' && n.quizAsked === 0);
      if (untested.length) return this.toolError(sessionId, `Chưa kiểm tra các bước: ${untested.map((n) => n.title).join(', ')}. Hỏi quiz check cho từng bước, hoặc finish với early: true nếu người học muốn dừng.`);
    }
    if (tool.name === 'explain') {
      const unknown = (value.sources as string[]).filter((ref) => !live.pack?.slideRefs.has(ref));
      if (unknown.length) return this.toolError(sessionId, `Nguồn không có trong tài liệu: ${unknown.join(', ')}.`);
    }
    if (tool.name === 'mark_node') {
      await this.prisma.tutorPlanNode.updateMany({ where: { sessionId, key: value.nodeKey }, data: { status: value.status, note: value.note ?? null } });
    }

    live.toolErrors = 0;
    const toolCallId = toolUseId ?? randomUUID();
    // Registered before the call is announced, so an instant answer always finds it.
    const answered = tool.waits ? new Promise<string>((resolve) => live.pending.set(toolCallId, resolve)) : null;
    await this.append(sessionId, 'tool_call', { toolCallId, name: tool.name, args: value, waits: tool.waits });
    if (step.phase !== session.phase) {
      await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { phase: step.phase } });
      await this.append(sessionId, 'phase_change', { from: session.phase, to: step.phase });
    }
    if (tool.name === 'finish') {
      const by = live.ending ? 'learner' : 'tutor';
      if (live.ending) clearTimeout(live.ending);
      live.ending = null;
      await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { status: 'ENDED', endedAt: new Date(), assessment: value.assessment } });
      // The session ends even if the cards cannot be stored; they are a bonus, not the lesson.
      const cards = await writeTutorCards(this.prisma, {
        sessionId, ownerId: session.ownerId, weekId: session.weekId, runtime: session.runtime, cards: value.cards ?? []
      }).catch((error: unknown) => {
        this.logger.warn(`Tutor cards for ${sessionId} not stored: ${error instanceof Error ? error.message : String(error)}`);
        return 0;
      });
      await this.append(sessionId, 'ended', { by, recap: value.recap, nextSteps: value.nextSteps, assessment: value.assessment, cards });
    }
    if (!answered) return { text: JSON.stringify({ ok: true }) };
    if (live.pending.has(toolCallId)) {
      await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { status: 'WAITING_LEARNER' } });
      // An answer that landed during the write already set RUNNING; do not leave the session waiting.
      if (!live.pending.has(toolCallId)) await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { status: 'RUNNING' } });
    }
    return { wait: answered };
  }

  private async toolError(sessionId: string, message: string): Promise<{ text: string; isError: true }> {
    const live = await this.ensureLive(sessionId);
    live.toolErrors++;
    await this.append(sessionId, 'tool_result', { ok: false, error: message });
    if (live.toolErrors >= MAX_TOOL_ERRORS) await this.fail(sessionId, `Claude gọi công cụ sai ${MAX_TOOL_ERRORS} lần liên tiếp: ${message}`);
    return { text: message, isError: true };
  }

  private async onCliEvent(sessionId: string, event: CliEvent): Promise<void> {
    const live = await this.ensureLive(sessionId);
    if (event.kind === 'text_delta') {
      for (const listener of live.listeners) listener({ type: 'delta', text: event.text });
      return;
    }
    if (event.kind === 'init') {
      await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { cliVersion: event.version.slice(0, 40) || null } });
      return;
    }
    if (event.kind === 'assistant_text') {
      if (event.text.trim()) await this.append(sessionId, 'assistant_text', { text: event.text });
      return;
    }
    if (event.kind === 'usage') {
      // Counted per API call so a turn cut off before its `result` still shows what it used.
      const session = await this.prisma.tutorSession.findFirst({ where: { id: sessionId } });
      live.unbilledUsd += (session && estimateCostUsd(session.model, event)) ?? 0;
      await this.prisma.tutorSession.update({
        where: { id: sessionId },
        data: {
          inputTokens: { increment: event.inputTokens + event.cacheWrite5mTokens + event.cacheWrite1hTokens + event.cacheReadTokens },
          outputTokens: { increment: event.outputTokens }
        }
      });
      return;
    }
    if (event.kind !== 'result') return;
    // total_cost_usd is cumulative for this process and already covers the estimated part.
    if (event.costUsd !== null) {
      live.unbilledUsd = 0;
      await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { costUsd: live.costBase + event.costUsd } });
    }
    const session = await this.prisma.tutorSession.findFirst({ where: { id: sessionId } });
    if (!session || CLOSED.includes(session.status)) {
      live.process?.abort();
      return;
    }
    const runtime = this.runtimes.get(session.runtime);
    if (!event.ok) {
      if (event.authError) {
        runtime?.invalidate();
        return this.fail(sessionId, `Server mất đăng nhập ${runtime?.label ?? 'runtime'}, cần đăng nhập lại.`);
      }
      await this.append(sessionId, 'error', { message: event.text.slice(0, 500) || `${runtime?.label ?? 'Runtime'} trả về lỗi.` });
      await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { status: 'IDLE', lastError: event.text.slice(0, 500) || null } });
      return;
    }
    if (live.pending.size === 0 && live.process?.alive) {
      if (live.nudges < MAX_NUDGES) {
        live.nudges++;
        live.process.sendUser(live.ending ? STOP_TEXT : nudgeText(runtime?.toolPrefix ?? 'mcp__studysnap__'));
      } else {
        await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { status: 'IDLE' } });
      }
    }
  }

  private async onExit(sessionId: string, child: TutorRuntimeProcess | null, info: ExitInfo): Promise<void> {
    const live = await this.ensureLive(sessionId);
    // A child that was already replaced by a respawn must not detach the new one.
    if (live.process && live.process !== child) return;
    live.process = null;
    live.pending.clear();
    if (live.ending) return this.closeByLearner(sessionId);
    await this.settleUnbilled(sessionId, live);
    const session = await this.prisma.tutorSession.findFirst({ where: { id: sessionId } });
    if (!session || CLOSED.includes(session.status)) return;
    const runtime = this.runtimes.get(session.runtime);
    const stderr = (child?.stderrTail ?? '').trim();
    if (info.reason === 'exit' && info.code !== 0 && AUTH_FAILURE_TEXT.test(stderr)) {
      runtime?.invalidate();
      return this.fail(sessionId, `Server mất đăng nhập ${runtime?.label ?? 'runtime'}, cần đăng nhập lại.`);
    }
    if (session.status === 'WAITING_LEARNER') return;
    if (info.reason === 'turn-timeout' || (info.reason === 'exit' && info.code !== 0)) {
      const detail = stderr ? `: ${stderr.slice(-200)}` : '';
      await this.append(sessionId, 'error', { message: info.reason === 'turn-timeout' ? `${runtime?.label ?? 'Runtime'} quá thời gian trả lời.` : `${runtime?.label ?? 'Runtime'} dừng (mã ${info.code})${detail}` });
    }
    await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { status: 'IDLE' } });
  }

  /** Books the estimate of usage no `result` priced, once: the child is gone or the session is ending. */
  private async settleUnbilled(sessionId: string, live: Live): Promise<void> {
    const amount = live.unbilledUsd;
    if (amount <= 0) return;
    live.unbilledUsd = 0;
    const session = await this.prisma.tutorSession.findFirst({ where: { id: sessionId } });
    const current = session?.costUsd === null || session?.costUsd === undefined ? 0 : Number(session.costUsd);
    await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { costUsd: current + amount } });
  }

  private async fail(sessionId: string, message: string): Promise<void> {
    await this.prisma.tutorSession.update({ where: { id: sessionId }, data: { status: 'FAILED', lastError: message.slice(0, 500), endedAt: new Date() } });
    await this.append(sessionId, 'error', { message });
    this.abortLive(sessionId);
    this.logger.warn(`tutor session ${sessionId} failed`);
  }

  private queueCli(sessionId: string, work: () => Promise<void>): void {
    void this.ensureLive(sessionId).then((live) => {
      live.cliChain = live.cliChain.then(work).catch((error) => this.logger.error(`tutor ${sessionId}: ${error instanceof Error ? error.message : error}`));
    });
  }

  private append(sessionId: string, kind: string, payload: unknown): Promise<number> {
    return this.ensureLive(sessionId).then((live) => {
      const write = live.appendChain.catch(() => undefined).then(async () => {
        const seq = ++live.nextSeq;
        const row = await this.prisma.tutorEvent.create({ data: { sessionId, seq, kind, payload: payload as object } });
        const event = this.publicEvent(seq, kind, payload, (row as { createdAt?: Date }).createdAt);
        for (const listener of live.listeners) listener({ type: 'event', event });
        return seq;
      });
      live.appendChain = write;
      return write;
    });
  }

  private readonly creating = new Map<string, Promise<Live>>();

  private ensureLive(sessionId: string): Promise<Live> {
    const existing = this.lives.get(sessionId);
    if (existing) return Promise.resolve(existing);
    let pending = this.creating.get(sessionId);
    if (!pending) {
      pending = this.prisma.tutorEvent.aggregate({ where: { sessionId }, _max: { seq: true } }).then((agg) => {
        const live: Live = {
          process: null, pending: new Map(), listeners: new Set(), appendChain: Promise.resolve(), cliChain: Promise.resolve(), toolChain: Promise.resolve(),
          nextSeq: agg._max.seq ?? 0, toolErrors: 0, nudges: 0, pack: null, systemPrompt: null, costBase: 0, unbilledUsd: 0, ending: null
        };
        this.lives.set(sessionId, live);
        this.creating.delete(sessionId);
        return live;
      });
      this.creating.set(sessionId, pending);
    }
    return pending;
  }

  /**
   * Material by course mode: FULL uses the week's READY slides and confirmed captures; PHOTO_NOTES
   * every capture of the course with OCR text (NONE or CONFIRMED); TUTOR_FREE has none.
   */
  private async buildPack(ownerId: string, week: Week & { course: Course }) {
    const { mode } = week.course;
    const [decks, captures] = mode === 'TUTOR_FREE' ? [[], []] : await Promise.all([
      mode === 'FULL'
        ? this.prisma.deck.findMany({ where: { weekId: week.id, status: 'READY' }, orderBy: { createdAt: 'asc' }, include: { slides: { orderBy: { index: 'asc' } } } })
        : [],
      this.prisma.capture.findMany({
        where: mode === 'FULL'
          ? { weekId: week.id, ownerId, matchStatus: 'CONFIRMED' }
          : { week: { courseId: week.courseId }, ownerId, matchStatus: { in: ['NONE', 'CONFIRMED'] } },
        orderBy: { takenAt: 'asc' }
      })
    ]);
    const slides = decks.flatMap((deck) => deck.slides.filter((s) => s.text.trim()).map((s) => ({ deck, slide: s })));
    const shots = captures.filter((c) => c.ocrText.trim());
    const refs: Record<string, { slideId?: string; deckId?: string; index?: number; captureId?: string }> = {};
    slides.forEach(({ deck, slide }, i) => { refs[`slide:${i + 1}`] = { slideId: slide.id, deckId: deck.id, index: slide.index }; });
    shots.forEach((capture, i) => { refs[`capture:${i + 1}`] = { captureId: capture.id }; });
    const pack = buildContextPack({
      course: week.course.title,
      week: mode === 'FULL' ? week.title : null,
      slides: slides.map(({ deck, slide }) => ({ deckTitle: deck.fileName, index: slide.index, text: slide.text, exercise: deck.kind === 'EXERCISE' })),
      captures: shots.map((capture, i) => ({ n: i + 1, ocrText: capture.ocrText }))
    }, this.config.get('TUTOR_CONTEXT_MAX_CHARS', { infer: true }));
    const profile = renderLearnerProfile(await loadLearnerProfile(this.prisma, ownerId, week.courseId));
    return { pack, refs, systemPrompt: loadSystemPrompt(pack.text, mode, week.course.title, profile, week.course.organization) };
  }

  private async owned(actor: TutorActor, sessionId: string): Promise<TutorSession> {
    // Owner only: when the host turns the switch off, learners can still finish what they started.
    const session = await this.prisma.tutorSession.findFirst({ where: { id: sessionId, ownerId: actor.id } });
    if (!session) throw new DomainException(HttpStatus.NOT_FOUND, 'TUTOR_SESSION_NOT_FOUND', 'Không tìm thấy buổi học.');
    return session;
  }

  /** A new lesson needs the host to offer the tutor (or an admin) and the learner to have opted in. */
  private async assertAccess(actor: TutorActor, runtime: TutorRuntime): Promise<void> {
    const { offered, optedIn } = await this.gate.access(actor);
    if (!offered) {
      throw new DomainException(HttpStatus.FORBIDDEN, 'TUTOR_NOT_OFFERED', `Máy chủ này chưa mở gia sư ${runtime.label} cho thành viên.`);
    }
    if (!optedIn) {
      throw new DomainException(HttpStatus.FORBIDDEN, 'TUTOR_NOT_ENABLED', 'Hãy bật gia sư AI trong Cài đặt trước.');
    }
  }

  private publicEvent(seq: number, kind: string, payload: unknown, createdAt?: Date): PublicEvent {
    const p = payload as any;
    const visible = kind === 'tool_call' ? { ...p, args: publicView(p.name, p.args) } : payload;
    return { seq, kind, payload: visible, ...(createdAt ? { createdAt } : {}) };
  }

  private sessionView(session: TutorSession) {
    return {
      id: session.id,
      weekId: session.weekId,
      goal: session.goal,
      phase: session.phase,
      preferences: session.preferences,
      assessment: session.assessment ?? null,
      status: session.status,
      runtime: session.runtime,
      model: session.model,
      cliVersion: session.cliVersion,
      inputTokens: session.inputTokens,
      outputTokens: session.outputTokens,
      costUsd: session.costUsd === null ? null : Number(session.costUsd),
      lastError: session.lastError,
      createdAt: session.createdAt,
      endedAt: session.endedAt
    };
  }
}
