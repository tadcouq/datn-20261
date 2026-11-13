#!/usr/bin/env node
// Test double for `codex exec [resume] --json`. Usage: node fake-codex.mjs <script.json> <log.jsonl> <counter-file> [codex args...]
// The script is an array of turns (one per invocation); a turn is an array of steps:
//   {say} | {call:{name,args}} | {done:true} | {fail:"message"} | {stderr} | {exit:code} | {hang:true}
// Every invocation appends {argv, stdin, token, cwd, agents} to the log.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const [scriptPath, logPath, counterPath, ...args] = process.argv.slice(2);
const emit = (value) => process.stdout.write(JSON.stringify(value) + '\n');
const readStdin = async () => { let text = ''; for await (const chunk of process.stdin) text += chunk; return text; };

const turnNo = existsSync(counterPath) ? Number(readFileSync(counterPath, 'utf8')) : 0;
writeFileSync(counterPath, String(turnNo + 1));
const steps = JSON.parse(readFileSync(scriptPath, 'utf8'))[turnNo] ?? [];
const stdin = await readStdin();
const agentsPath = join(process.cwd(), 'AGENTS.md');
appendFileSync(logPath, JSON.stringify({
  argv: args, stdin, token: process.env.STUDYSNAP_MCP_TOKEN ?? null, apiKey: process.env.CODEX_API_KEY ?? null,
  cwd: process.cwd(), agents: existsSync(agentsPath) ? readFileSync(agentsPath, 'utf8') : null
}) + '\n');

const config = (key) => { const hit = args.find((a) => a.startsWith(key + '=')); return hit ? JSON.parse(hit.slice(key.length + 1)) : null; };
const url = config('mcp_servers.studysnap.url');
const resume = args[1] === 'resume';
const threadId = resume ? args[args.indexOf('-') - 1] : '019e0000-aaaa-7000-8000-000000000001';

let client = null;
let itemNo = 0;
emit({ type: 'thread.started', thread_id: threadId });
emit({ type: 'turn.started' });
for (const step of steps) {
  if (step.say !== undefined) emit({ type: 'item.completed', item: { id: `item_${itemNo++}`, type: 'agent_message', text: step.say } });
  else if (step.call) {
    const item = { id: `item_${itemNo++}`, type: 'mcp_tool_call', server: 'studysnap', tool: step.call.name, arguments: step.call.args, result: null, error: null, status: 'in_progress' };
    emit({ type: 'item.started', item });
    if (!client) {
      client = new Client({ name: 'fake-codex', version: '0.0.0' });
      await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${process.env.STUDYSNAP_MCP_TOKEN}` } } }));
    }
    const result = await client.callTool({ name: step.call.name, arguments: step.call.args }, undefined, { timeout: 600_000 });
    emit({ type: 'item.completed', item: { ...item, result: { content: result.content, structured_content: null }, status: result.isError ? 'failed' : 'completed' } });
  } else if (step.done) emit({ type: 'turn.completed', usage: { input_tokens: 1000, cached_input_tokens: 400, cache_write_input_tokens: 0, output_tokens: 20, reasoning_output_tokens: 0 } });
  else if (step.fail !== undefined) { emit({ type: 'turn.failed', error: { message: step.fail } }); process.exit(1); }
  else if (step.stderr !== undefined) process.stderr.write(step.stderr + '\n');
  else if (step.exit !== undefined) process.exit(step.exit);
  else if (step.hang) await new Promise(() => setInterval(() => {}, 1000));
}
await client?.close();
process.exit(0);
