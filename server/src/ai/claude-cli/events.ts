import type { TokenUsage } from './pricing';

export type CliEvent =
  | { kind: 'init'; version: string; model: string; mcpServers: { name: string; status: string }[] }
  | { kind: 'text_delta'; text: string }
  | { kind: 'assistant_text'; text: string }
  | { kind: 'tool_use'; id: string; name: string; input: unknown }
  | { kind: 'result'; ok: boolean; text: string; inputTokens: number; outputTokens: number; costUsd: number | null; authError: boolean }
  | { kind: 'retry'; error: string }
  /** Final usage of one API call (cached input included); arrives before the turn's `result`. */
  | ({ kind: 'usage' } & TokenUsage);

type Line = Record<string, any>;

const AUTH_STATUSES = new Set([401]);
/** Wording of a logged-out or expired CLI login when no structured status is attached. */
export const AUTH_FAILURE_TEXT = /not logged in|please run \/login|invalid api key|authentication[ _]failed|oauth token (?:has )?expired|token (?:has )?expired|\b401\b/i;

/**
 * Maps stream-json lines from `claude -p` to the events the tutor cares about. Stateful only to
 * remember an authentication retry that precedes the final result. Subagent frames and unknown
 * shapes are ignored.
 */
export function createEventMapper(): (line: unknown) => CliEvent[] {
  let sawAuthRetry = false;
  // message_start carries the 5 min / 1 h split of cache writes; message_delta carries the final totals.
  let cacheWrite5m: number | null = null;
  return (raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const line = raw as Line;
    if (line.parent_tool_use_id) return [];
    switch (line.type) {
      case 'system':
        if (line.subtype === 'init') {
          return [{
            kind: 'init',
            version: String(line.claude_code_version ?? ''),
            model: String(line.model ?? ''),
            mcpServers: Array.isArray(line.mcp_servers)
              ? line.mcp_servers.map((s: Line) => ({ name: String(s.name), status: String(s.status) }))
              : []
          }];
        }
        if (line.subtype === 'api_retry') {
          const error = String(line.error ?? 'unknown');
          if (error === 'authentication_failed' || AUTH_STATUSES.has(line.error_status)) sawAuthRetry = true;
          return [{ kind: 'retry', error }];
        }
        return [];
      case 'stream_event': {
        if (line.event?.type === 'message_start') {
          const split = line.event.message?.usage?.cache_creation;
          cacheWrite5m = split && typeof split.ephemeral_5m_input_tokens === 'number' ? split.ephemeral_5m_input_tokens : null;
          return [];
        }
        if (line.event?.type === 'message_delta' && line.event.usage) {
          const usage = line.event.usage;
          const count = (value: unknown) => (typeof value === 'number' && value > 0 ? value : 0);
          const cacheWrite = count(usage.cache_creation_input_tokens);
          const fiveMinute = cacheWrite5m === null ? cacheWrite : Math.min(cacheWrite, cacheWrite5m);
          cacheWrite5m = null;
          return [{
            kind: 'usage',
            inputTokens: count(usage.input_tokens),
            cacheWrite5mTokens: fiveMinute,
            cacheWrite1hTokens: cacheWrite - fiveMinute,
            cacheReadTokens: count(usage.cache_read_input_tokens),
            outputTokens: count(usage.output_tokens)
          }];
        }
        const delta = line.event?.delta;
        return line.event?.type === 'content_block_delta' && delta?.type === 'text_delta' && typeof delta.text === 'string'
          ? [{ kind: 'text_delta', text: delta.text }]
          : [];
      }
      case 'assistant':
        return (Array.isArray(line.message?.content) ? line.message.content : []).flatMap((block: Line): CliEvent[] => {
          if (block.type === 'text' && typeof block.text === 'string') return [{ kind: 'assistant_text', text: block.text }];
          if (block.type === 'tool_use') return [{ kind: 'tool_use', id: String(block.id), name: String(block.name), input: block.input }];
          return [];
        });
      case 'result': {
        const ok = line.subtype === 'success' && line.is_error !== true;
        const text = typeof line.result === 'string' ? line.result : '';
        const authError = !ok && (sawAuthRetry || AUTH_STATUSES.has(line.api_error_status) || AUTH_FAILURE_TEXT.test(text));
        sawAuthRetry = false;
        return [{
          kind: 'result',
          ok,
          text,
          inputTokens: Number(line.usage?.input_tokens ?? 0),
          outputTokens: Number(line.usage?.output_tokens ?? 0),
          costUsd: typeof line.total_cost_usd === 'number' ? line.total_cost_usd : null,
          authError
        }];
      }
      default:
        return [];
    }
  };
}
