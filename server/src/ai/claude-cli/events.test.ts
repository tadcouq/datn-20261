import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { createEventMapper, type CliEvent } from './events';
import { NdjsonSplitter } from './ndjson';

const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8');

function mapFixture(name: string): CliEvent[] {
  const splitter = new NdjsonSplitter();
  const map = createEventMapper();
  return splitter.push(fixture(name)).flatMap(map);
}

describe('NdjsonSplitter', () => {
  it('waits for the newline before emitting a line split across chunks', () => {
    const splitter = new NdjsonSplitter();
    assert.deepEqual(splitter.push('{"a":'), []);
    assert.deepEqual(splitter.push('1}\n{"b"'), [{ a: 1 }]);
    assert.deepEqual(splitter.push(':2}\n'), [{ b: 2 }]);
  });

  it('skips lines that are not JSON', () => {
    const splitter = new NdjsonSplitter();
    assert.deepEqual(splitter.push('oops\n{"ok":true}\n'), [{ ok: true }]);
    assert.equal(splitter.dropped, 1);
  });

  it('drops a line longer than the limit instead of buffering it forever', () => {
    const splitter = new NdjsonSplitter(16);
    assert.deepEqual(splitter.push('{"x":"' + 'y'.repeat(40)), []);
    assert.deepEqual(splitter.push('"}\n{"z":1}\n'), [{ z: 1 }]);
    assert.equal(splitter.dropped, 1);
  });
});

describe('stream-json event mapping', () => {
  it('maps a turn with text and a bridge tool call', () => {
    const events = mapFixture('turn-tool-call.ndjson');
    assert.deepEqual(events[0], { kind: 'init', version: '2.1.311', model: 'claude-sonnet-5-5', mcpServers: [{ name: 'studysnap', status: 'connected' }] });
    const deltas = events.filter((e) => e.kind === 'text_delta').map((e) => (e as { text: string }).text);
    assert.deepEqual(deltas, ['Chào bạn, ', 'mình hỏi trước nhé.']);
    assert.ok(events.some((e) => e.kind === 'assistant_text' && e.text === 'Chào bạn, mình hỏi trước nhé.'));
    const call = events.find((e) => e.kind === 'tool_use');
    assert.deepEqual(call, { kind: 'tool_use', id: 'toolu_01', name: 'mcp__studysnap__probe', input: { question: 'Hồi quy tuyến tính dự đoán gì?', format: 'free' } });
    const result = events.at(-1);
    assert.deepEqual(result, { kind: 'result', ok: true, text: 'Tốt lắm.', inputTokens: 120, outputTokens: 45, costUsd: 0.0123, authError: false });
  });

  it('reports each API call’s final usage from message_start + message_delta, counting cached input', () => {
    const map = createEventMapper();
    const frame = (event: unknown, parent: string | null = null) => ({ type: 'stream_event', event, parent_tool_use_id: parent });
    // Shapes copied from a real `claude -p --include-partial-messages` 2.1.311 run.
    assert.deepEqual(map(frame({ type: 'message_start', message: { id: 'msg_1', usage: {
      input_tokens: 2, cache_creation_input_tokens: 820, cache_read_input_tokens: 0,
      cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 820 }, output_tokens: 2
    } } })), []);
    assert.deepEqual(map(frame({ type: 'message_delta', usage: { input_tokens: 2, cache_creation_input_tokens: 820, cache_read_input_tokens: 0, output_tokens: 3159 } })), [{
      kind: 'usage', inputTokens: 2, cacheWrite5mTokens: 0, cacheWrite1hTokens: 820, cacheReadTokens: 0, outputTokens: 3159
    }]);
    // Subagent calls are not the tutor's own and are skipped.
    assert.deepEqual(map(frame({ type: 'message_delta', usage: { input_tokens: 5, output_tokens: 5 } }, 'toolu_sub')), []);
  });

  it('treats cache writes without a TTL breakdown as 5-minute writes', () => {
    const map = createEventMapper();
    const events = map({ type: 'stream_event', event: { type: 'message_delta', usage: { input_tokens: 1, cache_creation_input_tokens: 100, cache_read_input_tokens: 50, output_tokens: 7 } }, parent_tool_use_id: null });
    assert.deepEqual(events, [{ kind: 'usage', inputTokens: 1, cacheWrite5mTokens: 100, cacheWrite1hTokens: 0, cacheReadTokens: 50, outputTokens: 7 }]);
  });

  it('flags an authentication failure', () => {
    const events = mapFixture('auth-error.ndjson');
    assert.ok(events.some((e) => e.kind === 'retry' && e.error === 'authentication_failed'));
    const result = events.at(-1);
    assert.equal(result?.kind, 'result');
    assert.equal(result?.kind === 'result' && result.ok, false);
    assert.equal(result?.kind === 'result' && result.authError, true);
  });

  it('recognises a logged-out CLI from the result text alone, but not a bare 403', () => {
    const map = createEventMapper();
    const loggedOut = map({ type: 'result', subtype: 'success', is_error: true, result: 'Not logged in · Please run /login' });
    assert.equal(loggedOut[0]?.kind === 'result' && loggedOut[0].authError, true);
    const forbidden = createEventMapper()({ type: 'result', subtype: 'success', is_error: true, api_error_status: 403, result: 'Model not allowed for this organization' });
    assert.equal(forbidden[0]?.kind === 'result' && forbidden[0].authError, false);
  });

  it('ignores unknown shapes', () => {
    const map = createEventMapper();
    assert.deepEqual(map({ type: 'system', subtype: 'hook_started' }), []);
    assert.deepEqual(map(42), []);
  });
});
