#!/usr/bin/env node
// Test double for `claude -p` stream-json. Usage: node fake-claude.mjs <script.json> <stdin-log> [claude args...]
// Script steps: {expectUser:true} | {say:"text"} | {call:{name, args}} | {result:{}} | {authFail:true} | {exit:code} | {hang:true}
import { appendFileSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const [scriptPath, stdinLog, ...args] = process.argv.slice(2);
const steps = JSON.parse(readFileSync(scriptPath, 'utf8'));
const mcpConfigPath = args[args.indexOf('--mcp-config') + 1];
const server = JSON.parse(readFileSync(mcpConfigPath, 'utf8')).mcpServers.studysnap;
const emit = (value) => process.stdout.write(JSON.stringify(value) + '\n');

const lines = [];
let waiting = null;
createInterface({ input: process.stdin }).on('line', (line) => {
  appendFileSync(stdinLog, line + '\n');
  if (waiting) {
    const resolve = waiting;
    waiting = null;
    resolve(line);
  } else lines.push(line);
});
const nextUser = () => (lines.length ? Promise.resolve(lines.shift()) : new Promise((resolve) => (waiting = resolve)));

let client = null;
async function mcp() {
  if (!client) {
    client = new Client({ name: 'fake-claude', version: '0.0.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(server.url), { requestInit: { headers: server.headers } }));
  }
  return client;
}

emit({ type: 'system', subtype: 'init', claude_code_version: '2.1.311', cwd: process.cwd(), tools: [], mcp_servers: [{ name: 'studysnap', status: 'connected' }], model: 'fake', slash_commands: [], session_id: 'fake' });
let callNo = 0;
for (const step of steps) {
  if (step.expectUser) await nextUser();
  else if (step.say !== undefined) {
    emit({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: step.say } }, parent_tool_use_id: null });
    emit({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: step.say }] }, parent_tool_use_id: null });
  } else if (step.call) {
    const id = `toolu_fake_${++callNo}`;
    const name = `mcp__studysnap__${step.call.name}`;
    emit({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input: step.call.args }] }, parent_tool_use_id: null });
    const result = await (await mcp()).callTool({ name: step.call.name, arguments: step.call.args, _meta: { 'claudecode/toolUseId': id } }, undefined, { timeout: 600_000 });
    emit({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, is_error: result.isError === true, content: result.content }] }, parent_tool_use_id: null });
  } else if (step.usage) {
    // One API call's usage, as `--include-partial-messages` reports it: message_start, then the final message_delta.
    const { input = 0, output = 0, cacheWrite = 0, cacheRead = 0 } = step.usage;
    const start = { input_tokens: input, cache_creation_input_tokens: cacheWrite, cache_read_input_tokens: cacheRead, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: cacheWrite }, output_tokens: 1 };
    emit({ type: 'stream_event', event: { type: 'message_start', message: { id: `msg_fake_${++callNo}`, usage: start } }, parent_tool_use_id: null });
    emit({ type: 'stream_event', event: { type: 'message_delta', usage: { ...start, output_tokens: output } }, parent_tool_use_id: null });
  } else if (step.result) {
    emit({ type: 'result', subtype: 'success', is_error: false, result: step.result.text ?? '', num_turns: 1, total_cost_usd: step.result.costUsd ?? 0.001, usage: { input_tokens: 10, output_tokens: 5 }, permission_denials: [] });
  } else if (step.authFail) {
    emit({ type: 'system', subtype: 'api_retry', attempt: 1, max_retries: 1, retry_delay_ms: 1, error_status: 401, error: 'authentication_failed' });
    emit({ type: 'result', subtype: 'success', is_error: true, api_error_status: 401, result: 'Please run /login', num_turns: 0, total_cost_usd: 0, usage: { input_tokens: 0, output_tokens: 0 }, permission_denials: [] });
  } else if (step.stderr !== undefined) {
    process.stderr.write(step.stderr + '\n');
  } else if (step.exit !== undefined) {
    process.exit(step.exit);
  } else if (step.hang) {
    await new Promise(() => {});
  }
}
await client?.close();
process.exit(0);
