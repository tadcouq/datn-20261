import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import type { CliEvent } from './events';
import type { BridgeTool } from './mcp-bridge';
import { ClaudeCliProcess, type ExitInfo } from './process';
import { fakeCli, type FakeStep } from './testing/fake-cli';

const probeTool = (answer: () => Promise<string>, seen: unknown[] = []): BridgeTool => ({
  name: 'probe',
  description: 'probe',
  inputSchema: { type: 'object' },
  handle: async (args) => { seen.push(args); return { text: await answer() }; }
});

async function run(steps: FakeStep[], options: { tools?: BridgeTool[]; idleMs?: number; turnTimeoutMs?: number; send?: string } = {}) {
  const fake = fakeCli(steps);
  const events: CliEvent[] = [];
  let resolveExit!: (info: ExitInfo) => void;
  const exited = new Promise<ExitInfo>((resolve) => (resolveExit = resolve));
  const process_ = await ClaudeCliProcess.start({
    bin: fake.bin,
    binArgs: fake.binArgs,
    model: 'sonnet',
    systemPrompt: 'Bạn là gia sư.',
    tools: options.tools ?? [],
    env: { PATH: process.env.PATH },
    turnTimeoutMs: options.turnTimeoutMs ?? 10_000,
    idleMs: options.idleMs ?? 10_000,
    onEvent: (event) => events.push(event),
    onExit: resolveExit
  });
  if (options.send !== undefined) process_.sendUser(options.send);
  return { process: process_, events, exited, stdinLog: fake.stdinLog };
}

describe('ClaudeCliProcess', () => {
  it('streams text, runs a bridged tool with its arguments and reports the result', async () => {
    const seen: unknown[] = [];
    const { events, exited, stdinLog } = await run(
      [{ expectUser: true }, { say: 'Chào bạn' }, { call: { name: 'probe', args: { question: 'Q?' } } }, { result: { text: 'xong' } }],
      { tools: [probeTool(async () => 'A', seen)], send: 'Mục tiêu: hiểu MSE' }
    );
    const info = await exited;
    assert.deepEqual(info, { code: 0, reason: 'exit' });
    assert.deepEqual(seen, [{ question: 'Q?' }]);
    assert.ok(events.some((e) => e.kind === 'text_delta' && e.text === 'Chào bạn'));
    assert.ok(events.some((e) => e.kind === 'tool_use' && e.name === 'mcp__studysnap__probe'));
    assert.ok(events.some((e) => e.kind === 'result' && e.ok));
    const first = JSON.parse(readFileSync(stdinLog, 'utf8').split('\n')[0]!);
    assert.deepEqual(first, { type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'Mục tiêu: hiểu MSE' }] }, parent_tool_use_id: null });
  });

  it('sends images as base64 blocks before the text', async () => {
    const { process: child, exited, stdinLog } = await run([{ expectUser: true }, { result: { text: 'chữ' } }]);
    child.sendUser('Chép chữ', [{ mediaType: 'image/png', data: 'iVBORw0K' }]);
    await exited;
    const first = JSON.parse(readFileSync(stdinLog, 'utf8').split('\n')[0]!);
    assert.deepEqual(first.message.content, [
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0K' } },
      { type: 'text', text: 'Chép chữ' }
    ]);
  });

  it('reports an authentication failure', async () => {
    const { events, exited } = await run([{ authFail: true }]);
    await exited;
    assert.ok(events.some((e) => e.kind === 'result' && !e.ok && e.authError));
  });

  it('reports a non-zero exit', async () => {
    const { exited } = await run([{ exit: 3 }]);
    assert.deepEqual(await exited, { code: 3, reason: 'exit' });
  });

  it('stops after the idle window and removes its temp files', async () => {
    const { process: child, exited } = await run([{ hang: true }], { idleMs: 200 });
    const dir = child.workDir;
    assert.equal((await exited).reason, 'idle');
    assert.equal(existsSync(dir), false);
    assert.equal(child.alive, false);
  });

  it('kills a turn that never produces a result', async () => {
    const { exited } = await run([{ expectUser: true }, { hang: true }], { turnTimeoutMs: 200, send: 'hi' });
    assert.equal((await exited).reason, 'turn-timeout');
  });

  it('does not count time spent waiting for the learner against the turn timeout', async () => {
    // The tool wait outlasts the turn timeout; the headroom covers spawning the fake CLI under a loaded test run.
    const slow = probeTool(() => new Promise((resolve) => setTimeout(() => resolve('A'), 1000)));
    const { exited, events } = await run(
      [{ expectUser: true }, { call: { name: 'probe', args: {} } }, { result: {} }],
      { tools: [slow], turnTimeoutMs: 600, send: 'hi' }
    );
    assert.equal((await exited).reason, 'exit');
    assert.ok(events.some((e) => e.kind === 'result' && e.ok));
  });

  it('abort ends the child', async () => {
    const { process: child, exited } = await run([{ hang: true }]);
    child.abort();
    assert.equal((await exited).reason, 'abort');
  });
});
