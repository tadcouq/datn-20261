// Pure tutor logic: server events → what the lesson screen shows. No React, no network.
import { layoutPlan } from './plan-layout';

export type TutorStatus = 'RUNNING' | 'WAITING_LEARNER' | 'IDLE' | 'FAILED' | 'ENDED';
export type TutorPhase = 'PREFS' | 'PROBE' | 'PLAN' | 'TEACH' | 'DONE';
export type TutorNodeStatus = 'UNKNOWN' | 'SHAKY' | 'KNOWN' | 'TAUGHT' | 'CHECKED';

export interface TutorEvent { seq: number; kind: string; payload: unknown; createdAt?: string }
/** `slide:N` / `capture:N` → what the tutor cited; numbers follow the order the server packed the week. */
export type TutorRefs = Record<string, { slideId?: string; deckId?: string; index?: number; captureId?: string }>;

export type QuestionKind = 'probe' | 'predict' | 'check' | 'pref';
export interface PendingQuestion { toolCallId: string; kind: QuestionKind; question: string; options: string[] | null; nodeTitle: string | null }
export interface TutorNode { key: string; title: string; status: TutorNodeStatus; note: string | null; dependsOn: string[]; summary: string | null; quizTarget: number; quizAsked: number }
export interface TutorPreferences { summary: string; minutes: number | null; depth: string; quizStyle: string; notes: string | null }
/** The tutor's rating of a session, written with `finish`. */
export interface TutorAssessment { understanding: number; strengths: string[]; weaknesses: string[]; reviewed?: { recalled: string[]; forgotten: string[] } }
/** `cards`: draft cards the tutor wrote at finish, waiting in the Card tab. */
export interface TutorEnding { by: 'tutor' | 'learner'; recap: string | null; nextSteps: string[]; assessment: TutorAssessment | null; cards: number }

export type TimelineItem =
  | { type: 'goal'; seq: number; goal: string }
  | { type: 'tutor_text'; seq: number; text: string }
  | { type: 'question'; seq: number; toolCallId: string; kind: QuestionKind; question: string; options: string[] | null; nodeTitle: string | null; nodeKey: string | null; answered: boolean }
  | { type: 'answer'; seq: number; answer: string; confidence: number | null }
  | { type: 'summary'; seq: number; summary: string; known: string[]; gaps: string[] }
  | { type: 'plan'; seq: number; titles: string[] }
  | { type: 'explain'; seq: number; nodeTitle: string | null; nodeKey: string | null; markdown: string; sources: string[] }
  | { type: 'error'; seq: number; message: string };

export interface TutorState {
  goal: string | null;
  refs: TutorRefs;
  items: TimelineItem[];
  nodes: TutorNode[];
  activeNodeKey: string | null;
  preferences: TutorPreferences | null;
  pending: PendingQuestion | null;
  /** The learner pressed end and the tutor is writing its wrap-up. */
  ending: boolean;
  ended: TutorEnding | null;
}

const ACTIVE: TutorStatus[] = ['RUNNING', 'WAITING_LEARNER', 'IDLE'];
/** A session that can still continue: answering or resuming brings its CLI back. */
export function isTutorActive(status: TutorStatus): boolean { return ACTIVE.includes(status); }

const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

/** A well-formed assessment, or null (missing, or from a server that sent something else). */
export function parseAssessment(value: unknown): TutorAssessment | null {
  const a = (value ?? null) as Record<string, any> | null;
  if (!a || !Number.isInteger(a.understanding) || a.understanding < 1 || a.understanding > 5) return null;
  const reviewed = a.reviewed && typeof a.reviewed === 'object' ? { recalled: strings(a.reviewed.recalled), forgotten: strings(a.reviewed.forgotten) } : undefined;
  return { understanding: a.understanding, strengths: strings(a.strengths), weaknesses: strings(a.weaknesses), ...(reviewed ? { reviewed } : {}) };
}

export function mergeEvents(existing: TutorEvent[], incoming: TutorEvent[]): TutorEvent[] {
  const bySeq = new Map(existing.map((event) => [event.seq, event]));
  for (const event of incoming) bySeq.set(event.seq, event);
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}

export function reduceTutor(events: TutorEvent[]): TutorState {
  const state: TutorState = { goal: null, refs: {}, items: [], nodes: [], activeNodeKey: null, preferences: null, pending: null, ending: false, ended: null };
  const answered = new Set<string>();
  const titleOf = (key: unknown) => state.nodes.find((node) => node.key === key)?.title ?? null;
  for (const event of events) {
    const p = (event.payload ?? {}) as Record<string, any>;
    switch (event.kind) {
      case 'goal':
        state.goal = text(p.goal);
        state.refs = (p.refs && typeof p.refs === 'object' ? p.refs : {}) as TutorRefs;
        state.items.push({ type: 'goal', seq: event.seq, goal: state.goal });
        break;
      case 'assistant_text':
        if (text(p.text).trim()) state.items.push({ type: 'tutor_text', seq: event.seq, text: text(p.text) });
        break;
      case 'learner_answer':
        answered.add(text(p.toolCallId));
        state.items.push({ type: 'answer', seq: event.seq, answer: text(p.answer), confidence: typeof p.confidence === 'number' ? p.confidence : null });
        break;
      case 'error':
        state.items.push({ type: 'error', seq: event.seq, message: text(p.message) });
        break;
      case 'ending':
        state.ending = true;
        break;
      case 'ended':
        state.ended = { by: p.by === 'tutor' ? 'tutor' : 'learner', recap: text(p.recap) || null, nextSteps: strings(p.nextSteps), assessment: parseAssessment(p.assessment), cards: typeof p.cards === 'number' && p.cards > 0 ? p.cards : 0 };
        state.ending = false;
        break;
      case 'tool_call': {
        const args = (p.args ?? {}) as Record<string, any>;
        const toolCallId = text(p.toolCallId);
        if (p.name === 'probe' || p.name === 'quiz' || p.name === 'ask_pref') {
          const kind: QuestionKind = p.name === 'probe' ? 'probe' : p.name === 'ask_pref' ? 'pref' : args.kind === 'predict' ? 'predict' : 'check';
          const options = p.name === 'ask_pref' ? (strings(args.options).length ? strings(args.options) : null) : args.format === 'choice' ? strings(args.options) : null;
          state.items.push({ type: 'question', seq: event.seq, toolCallId, kind, question: text(args.question), options, nodeTitle: titleOf(args.nodeKey), nodeKey: text(args.nodeKey) || null, answered: false });
          if (p.name === 'quiz') {
            const node = state.nodes.find((candidate) => candidate.key === args.nodeKey);
            if (node) { state.activeNodeKey = node.key; if (kind === 'check') node.quizAsked += 1; }
          }
        } else if (p.name === 'prefs_done') {
          state.preferences = {
            summary: text(args.summary), minutes: typeof args.minutes === 'number' ? args.minutes : null,
            depth: text(args.depth), quizStyle: text(args.quizStyle), notes: text(args.notes) || null
          };
        } else if (p.name === 'probe_done') {
          state.items.push({ type: 'summary', seq: event.seq, summary: text(args.summary), known: strings(args.known), gaps: strings(args.gaps) });
        } else if (p.name === 'plan_init') {
          const nodes = Array.isArray(args.nodes) ? args.nodes : [];
          state.nodes = nodes.map((node: any) => ({ key: text(node.key), title: text(node.title), status: 'UNKNOWN' as TutorNodeStatus, note: null,
            dependsOn: strings(node.dependsOn), summary: text(node.summary) || null,
            quizTarget: typeof node.quizTarget === 'number' && node.quizTarget >= 1 ? Math.floor(node.quizTarget) : 1, quizAsked: 0
          }));
          state.activeNodeKey = null;
          state.items.push({ type: 'plan', seq: event.seq, titles: state.nodes.map((node) => node.title) });
        } else if (p.name === 'explain') {
          if (state.nodes.some((node) => node.key === args.nodeKey)) state.activeNodeKey = text(args.nodeKey);
          state.items.push({ type: 'explain', seq: event.seq, nodeTitle: titleOf(args.nodeKey), nodeKey: text(args.nodeKey) || null, markdown: text(args.markdown), sources: strings(args.sources) });
        } else if (p.name === 'mark_node') {
          const node = state.nodes.find((candidate) => candidate.key === args.nodeKey);
          if (node) { node.status = args.status as TutorNodeStatus; node.note = text(args.note) || null; }
        }
        break;
      }
      default:
        break; // tool_result, phase_change: bookkeeping the learner does not need to read
    }
  }
  for (const item of state.items) if (item.type === 'question') item.answered = answered.has(item.toolCallId);
  const open = [...state.items].reverse().find((item) => item.type === 'question' && !item.answered);
  // While ending, the server already answered the open question with the stop request.
  state.pending = !state.ended && !state.ending && open?.type === 'question'
    ? { toolCallId: open.toolCallId, kind: open.kind, question: open.question, options: open.options, nodeTitle: open.nodeTitle }
    : null;
  return state;
}

/** Server node rows (GET /tutor/sessions/:id) → the nodes the graph draws. */
export function nodesFromDetail(detail: { nodes: { key: string; title: string; dependsOn: string[]; status: TutorNodeStatus; note: string | null; summary?: string | null; quizTarget?: number; quizAsked?: number }[] }): TutorNode[] {
  return detail.nodes.map((node) => ({
    key: node.key, title: node.title, status: node.status, note: node.note, dependsOn: node.dependsOn ?? [],
    summary: node.summary ?? null, quizTarget: node.quizTarget && node.quizTarget >= 1 ? node.quizTarget : 1, quizAsked: node.quizAsked ?? 0
  }));
}

export interface PlanCounts { total: number; known: number; checked: number }
/** Progress of a roadmap: `done` counts checked steps; `ratio` is 0..1 (0 when there is no plan). */
export function planProgress(plan: PlanCounts): { done: number; total: number; ratio: number } {
  const total = Math.max(0, plan.total);
  const done = Math.min(total, Math.max(0, plan.checked));
  return { done, total, ratio: total ? done / total : 0 };
}

/** Roadmap steps in teaching order: by dependency depth, then left to right as the graph draws them. */
export function planOutline(nodes: TutorNode[]): TutorNode[] {
  const at = new Map(layoutPlan(nodes).nodes.map((placed) => [placed.key, placed]));
  return [...nodes].sort((a, b) => at.get(a.key)!.layer - at.get(b.key)!.layer || at.get(a.key)!.x - at.get(b.key)!.x);
}

const LINE_CHARS = 24;
/** Splits a node title on spaces into at most three lines of about LINE_CHARS, ending with "…" when it is cut. */
export function titleLines(title: string): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of title.trim().split(/\s+/).filter(Boolean)) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= LINE_CHARS || !current) { current = next; continue; }
    lines.push(current);
    current = word;
  }
  if (current) lines.push(current);
  const cut = (line: string) => (line.length > LINE_CHARS + 2 ? `${line.slice(0, LINE_CHARS)}…` : line);
  if (lines.length <= 3) return lines.map(cut);
  const third = cut(lines[2]!);
  return [cut(lines[0]!), cut(lines[1]!), third.endsWith('…') ? third : `${third}…`];
}

/** Runtime entry the tutor card reads: the new `tutor` key wins, older servers only send `claudeAgent`. */
export function pickTutorRuntime<T>(runtimes: { tutor?: T; claudeAgent?: T }): T | null {
  return runtimes.tutor ?? runtimes.claudeAgent ?? null;
}

export function sourceLabel(source: string, refs: TutorRefs): { kind: 'slide' | 'capture'; number: number } {
  const [kind, raw] = source.split(':');
  const n = Number(raw);
  if (kind === 'capture') return { kind: 'capture', number: n };
  return { kind: 'slide', number: refs[source]?.index ?? n };
}

// ---------- Server-sent events ----------
export interface SseMessage { event: string; id: string | null; data: string }

export function createSseParser(): { push(chunk: string): SseMessage[] } {
  let buffer = '';
  return {
    push(chunk) {
      buffer += chunk.replace(/\r\n/g, '\n');
      const messages: SseMessage[] = [];
      let index: number;
      while ((index = buffer.indexOf('\n\n')) >= 0) {
        const frame = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        let event = 'message';
        let id: string | null = null;
        const data: string[] = [];
        for (const line of frame.split('\n')) {
          if (!line || line.startsWith(':')) continue;
          const colon = line.indexOf(':');
          const field = colon < 0 ? line : line.slice(0, colon);
          const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '');
          if (field === 'event') event = value;
          else if (field === 'id') id = value;
          else if (field === 'data') data.push(value);
        }
        if (data.length) messages.push({ event, id, data: data.join('\n') });
      }
      return messages;
    }
  };
}

// ---------- Minimal markdown (what the tutor's explain tool writes) ----------
export interface Span { text: string; bold?: true; italic?: true; code?: true }
export type MarkdownBlock =
  | { type: 'heading'; spans: Span[] }
  | { type: 'paragraph'; spans: Span[] }
  | { type: 'bullet'; marker: string; spans: Span[] };

const INLINE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|(?<![\w*])\*[^*\s][^*\n]*\*(?![\w*]))/g;

export function parseInline(source: string): Span[] {
  const spans: Span[] = [];
  let last = 0;
  for (const match of source.matchAll(INLINE)) {
    const token = match[0];
    if (match.index > last) spans.push({ text: source.slice(last, match.index) });
    if (token.startsWith('**')) spans.push({ text: token.slice(2, -2), bold: true });
    else if (token.startsWith('`')) spans.push({ text: token.slice(1, -1), code: true });
    else spans.push({ text: token.slice(1, -1), italic: true });
    last = match.index + token.length;
  }
  if (last < source.length) spans.push({ text: source.slice(last) });
  return spans;
}

export function parseMarkdown(source: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', spans: parseInline(paragraph.join(' ')) });
    paragraph = [];
  };
  for (const raw of source.split('\n')) {
    const line = raw.trim();
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    const numbered = line.match(/^(\d+[.)])\s+(.*)$/);
    if (!line) flush();
    else if (heading) { flush(); blocks.push({ type: 'heading', spans: parseInline(heading[1]!) }); }
    else if (bullet) { flush(); blocks.push({ type: 'bullet', marker: '•', spans: parseInline(bullet[1]!) }); }
    else if (numbered) { flush(); blocks.push({ type: 'bullet', marker: numbered[1]!.replace(')', '.'), spans: parseInline(numbered[2]!) }); }
    else paragraph.push(line);
  }
  flush();
  return blocks;
}
