import type { TutorPhase } from '@prisma/client';

const PROBE_TOOLS = new Set(['probe', 'probe_done']);
const PREFS_TOOLS = new Set(['ask_pref', 'prefs_done']);
const NODE_TOOLS = new Set(['explain', 'quiz', 'mark_node']);

/**
 * Phase after a tool call, or an error telling Claude what to do instead. PROBE → PREFS on
 * `probe_done`; PREFS → PLAN on `prefs_done`; PLAN → TEACH on the first explain/quiz tagged with a planned node; DONE on `finish`.
 */
export function nextPhase(current: TutorPhase, toolName: string, args: unknown, knownNodeKeys: Set<string>): { phase: TutorPhase; error: string | null } {
  const stay = { phase: current, error: null };
  const refuse = (error: string) => ({ phase: current, error });
  const nodeKey = (args as { nodeKey?: unknown } | null)?.nodeKey;

  if (current === 'DONE') return refuse('Buổi học đã kết thúc.');
  // The learner stopping: the tutor wraps up with an assessment from whatever phase it is in.
  if (toolName === 'finish' && (args as { early?: unknown } | null)?.early === true) return { phase: 'DONE', error: null };
  if (current === 'PROBE') {
    if (toolName === 'probe_done') return { phase: 'PREFS', error: null };
    return PROBE_TOOLS.has(toolName) ? stay : refuse('Đang thăm dò: dùng probe, rồi probe_done trước khi hỏi điều kiện học.');
  }
  if (current === 'PREFS') {
    if (toolName === 'prefs_done') return { phase: 'PLAN', error: null };
    return toolName === 'ask_pref' ? stay : refuse('Đang hỏi điều kiện học: dùng ask_pref, rồi prefs_done trước khi lập kế hoạch.');
  }
  if (PREFS_TOOLS.has(toolName)) return refuse('Đã qua pha hỏi điều kiện học.');
  if (PROBE_TOOLS.has(toolName)) return refuse('Đã qua pha thăm dò.');
  if (toolName === 'finish') return current === 'TEACH' ? { phase: 'DONE', error: null } : refuse('Chưa dạy bước nào, chưa thể kết thúc.');
  if (toolName === 'plan_init') return current === 'PLAN' ? stay : refuse('Kế hoạch đã được lập.');
  if (NODE_TOOLS.has(toolName)) {
    if (!knownNodeKeys.size) return refuse('Cần plan_init trước khi giảng.');
    if (typeof nodeKey !== 'string' || !knownNodeKeys.has(nodeKey)) return refuse(`Bước "${String(nodeKey)}" không có trong kế hoạch.`);
    return current === 'PLAN' && toolName !== 'mark_node' ? { phase: 'TEACH', error: null } : stay;
  }
  return refuse(`Không có công cụ ${toolName}.`);
}
