import { AUTH_FAILURE_TEXT, type CliEvent } from '../claude-cli/events';

type Line = Record<string, any>;

/**
 * Maps `codex exec --json` lines to the shared CliEvent union. One mapper per process: it remembers the
 * thread id (needed to resume) and the last assistant message (the turn's result text). `error` lines
 * are reconnect noise; the real failure is `turn.failed`. Items of other kinds (reasoning, warnings) are ignored.
 */
export class CodexEventMapper {
  threadId: string | null = null;
  private lastText = '';

  map(raw: unknown): CliEvent[] {
    if (!raw || typeof raw !== 'object') return [];
    const line = raw as Line;
    switch (line.type) {
      case 'thread.started':
        if (this.threadId) return []; // a resumed turn announces the same thread again
        this.threadId = typeof line.thread_id === 'string' ? line.thread_id : null;
        return [{ kind: 'init', version: '', model: '', mcpServers: [] }];
      case 'turn.started':
        this.lastText = '';
        return [];
      case 'item.completed': {
        const item = line.item as Line | undefined;
        if (item?.type === 'agent_message' && typeof item.text === 'string') {
          this.lastText = item.text;
          return [{ kind: 'assistant_text', text: item.text }];
        }
        return [];
      }
      case 'item.started': {
        const item = line.item as Line | undefined;
        if (item?.type !== 'mcp_tool_call') return [];
        return [{ kind: 'tool_use', id: String(item.id), name: `mcp__${String(item.server)}__${String(item.tool)}`, input: item.arguments }];
      }
      case 'error': {
        const message = String(line.message ?? '');
        return /^reconnecting/i.test(message) ? [{ kind: 'retry', error: message }] : [];
      }
      case 'turn.completed': {
        const usage = (line.usage ?? {}) as Line;
        const count = (value: unknown) => (typeof value === 'number' && value > 0 ? value : 0);
        const cached = count(usage.cached_input_tokens);
        const input = count(usage.input_tokens);
        return [
          // Codex reports input including the cached part.
          { kind: 'usage', inputTokens: Math.max(0, input - cached), cacheWrite5mTokens: 0, cacheWrite1hTokens: 0, cacheReadTokens: cached, outputTokens: count(usage.output_tokens) },
          { kind: 'result', ok: true, text: this.lastText, inputTokens: input, outputTokens: count(usage.output_tokens), costUsd: null, authError: false }
        ];
      }
      case 'turn.failed': {
        const text = String(line.error?.message ?? 'Codex turn failed');
        return [{ kind: 'result', ok: false, text, inputTokens: 0, outputTokens: 0, costUsd: null, authError: AUTH_FAILURE_TEXT.test(text) }];
      }
      default:
        return [];
    }
  }
}
