import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import type { CliEvent } from '../claude-cli/events';
import type { BridgeTool } from '../claude-cli/mcp-bridge';
import { NdjsonSplitter } from '../claude-cli/ndjson';
import type { ExitInfo } from '../claude-cli/process';
import { buildCodexArgs } from './args';
import { CodexTutorRuntime } from './codex-runtime';
import { buildCodexEnv, codexAuthSource } from './env';
import { CodexEventMapper } from './events';
import { CodexLoginService } from './login';
import { CodexCliProcess } from './process';
import { CodexReadinessService } from './readiness';
import { fakeCodexAuthCli, fakeCodexCli, type FakeCodexStep } from './testing/fake-codex-cli';

const fixture = (name: string): CliEvent[] => {
  const mapper = new CodexEventMapper();
  return new NdjsonSplitter().push(readFileSync(join(__dirname, 'fixtures', name), 'utf8')).flatMap((line) => mapper.map(line));
};

describe('codex event mapping (real samples, codex 0.163.0)', () => {
  it('maps a turn with a bridged tool call and token usage', () => {
    const events = fixture('turn-tool.jsonl');
    assert.deepEqual(events.map((e) => e.kind), ['init', 'assistant_text', 'tool_use', 'assistant_text', 'usage', 'result']);
    assert.deepEqual(events[2], { kind: 'tool_use', id: 'item_1', name: 'mcp__studysnap__echo', input: { text: 'hi' } });
    assert.deepEqual(events[4], { kind: 'usage', inputTokens: 2522, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0, cacheReadTokens: 26368, outputTokens: 99 });
    assert.deepEqual(events[5], { kind: 'result', ok: true, text: 'ok', inputTokens: 28890, outputTokens: 99, costUsd: null, authError: false });
  });

  it('does not announce the thread again on a resumed turn', () => {
    const mapper = new CodexEventMapper();
    const lines = (name: string) => new NdjsonSplitter().push(readFileSync(join(__dirname, 'fixtures', name), 'utf8'));
    lines('turn-tool.jsonl').forEach((l) => mapper.map(l));
    const second = lines('turn-resume.jsonl').flatMap((l) => mapper.map(l));
    assert.equal(mapper.threadId, '01a1d482-0a00-73f2-aac2-42515a459d60');
    assert.ok(!second.some((e) => e.kind === 'init'));
    assert.ok(second.some((e) => e.kind === 'result' && e.text === 'again'));
  });

  it('turns a 401 into an authentication failure, ignoring reconnect noise as retries', () => {
    const events = fixture('turn-auth-failed.jsonl');
    assert.ok(events.some((e) => e.kind === 'retry'));
    assert.deepEqual(events.filter((e) => e.kind === 'result').map((e) => e.kind === 'result' && [e.ok, e.authError]), [[false, true]]);
  });

  it('reports a rejected model as a plain failure', () => {
    const result = fixture('turn-bad-model.jsonl').find((e) => e.kind === 'result');
    assert.ok(result?.kind === 'result' && !result.ok && !result.authError && result.text.includes('model_not_found'));
  });
});

describe('buildCodexArgs', () => {
  const first = buildCodexArgs({ model: '', mcpUrl: 'http://127.0.0.1:1/mcp', threadId: null });
  it('configures the bridge with a bearer token from the environment and shuts the built-ins off', () => {
    assert.deepEqual(first.slice(0, 2), ['exec', '--json']);
    assert.ok(first.includes('mcp_servers.studysnap.url="http://127.0.0.1:1/mcp"'));
    assert.ok(first.includes('mcp_servers.studysnap.bearer_token_env_var="STUDYSNAP_MCP_TOKEN"'));
    assert.ok(first.includes('mcp_servers.studysnap.default_tools_approval_mode="approve"'));
    assert.ok(first.includes('sandbox_mode="read-only"') && first.includes('approval_policy="never"') && first.includes('--ignore-user-config'));
    assert.ok(first.join(' ').includes('--disable shell_tool') && !first.join(' ').includes('--disable code_mode_host'));
    assert.ok(!first.includes('-m') && first.at(-1) === '-');
  });
  it('resumes by thread id and passes the model when set', () => {
    const next = buildCodexArgs({ model: 'gpt-x', mcpUrl: 'u', threadId: 'T1' });
    assert.deepEqual(next.slice(0, 3), ['exec', 'resume', '--json']);
    assert.deepEqual(next.slice(-2), ['T1', '-']);
    assert.equal(next[next.indexOf('-m') + 1], 'gpt-x');
  });
});

describe('buildCodexEnv', () => {
  it('lets only the CLI essentials through and maps OPENAI_API_KEY for exec', () => {
    const env = buildCodexEnv({ PATH: '/bin', HOME: '/h', CODEX_HOME: '/c', OPENAI_API_KEY: 'k', DATABASE_URL: 'secret', ANTHROPIC_API_KEY: 'x' }, { A: 'b' });
    assert.deepEqual(env, { PATH: '/bin', HOME: '/h', CODEX_HOME: '/c', CODEX_API_KEY: 'k', A: 'b' });
    assert.equal(codexAuthSource({ OPENAI_API_KEY: 'k' }), 'api-key');
    assert.equal(codexAuthSource({}), 'cli-login');
  });
});

const probeTool = (answer: () => Promise<string>, seen: unknown[] = []): BridgeTool => ({
  name: 'probe', description: 'probe', inputSchema: { type: 'object' },
  handle: async (args) => { seen.push(args); return { text: await answer() }; }
});

async function start(turns: FakeCodexStep[][], options: { tools?: BridgeTool[]; idleMs?: number; turnTimeoutMs?: number } = {}) {
  const fake = fakeCodexCli(turns);
  const events: CliEvent[] = [];
  const exits: ExitInfo[] = [];
  let resolveExit!: (info: ExitInfo) => void;
  const exited = new Promise<ExitInfo>((resolve) => (resolveExit = resolve));
  const proc = await CodexCliProcess.start({
    bin: fake.bin, binArgs: fake.binArgs, model: '', systemPrompt: 'Bạn là gia sư.', tools: options.tools ?? [],
    env: { PATH: process.env.PATH, OPENAI_API_KEY: 'sk-test' },
    turnTimeoutMs: options.turnTimeoutMs ?? 10_000, idleMs: options.idleMs ?? 10_000,
    onEvent: (event) => events.push(event), onExit: (info) => { exits.push(info); resolveExit(info); }
  });
  const results = () => events.filter((e) => e.kind === 'result').length;
  const until = async (count: number) => { for (let i = 0; i < 200 && results() < count; i++) await new Promise((r) => setTimeout(r, 25)); };
  return { proc, events, exits, exited, fake, until };
}

describe('CodexCliProcess', () => {
  it('runs a bridged tool, then resumes the same thread for the next turn', async () => {
    const seen: unknown[] = [];
    const { proc, events, fake, until } = await start(
      [[{ say: 'Chào' }, { call: { name: 'probe', args: { q: 1 } } }, { say: 'xong' }, { done: true }], [{ say: 'lại' }, { done: true }]],
      { tools: [probeTool(async () => 'A', seen)] }
    );
    proc.sendUser('Mục tiêu: MSE');
    await until(1);
    assert.equal(proc.alive, true);
    proc.sendUser('Tiếp');
    await until(2);
    assert.deepEqual(seen, [{ q: 1 }]);
    assert.ok(events.some((e) => e.kind === 'tool_use' && e.name === 'mcp__studysnap__probe'));
    const [one, two] = fake.invocations();
    assert.equal(one!.stdin, 'Mục tiêu: MSE');
    assert.equal(one!.agents, 'Bạn là gia sư.');
    assert.equal(one!.apiKey, 'sk-test');
    assert.ok(one!.token && one!.token.length > 20);
    assert.ok(!one!.argv.includes('resume'));
    assert.deepEqual(two!.argv.slice(0, 2), ['exec', 'resume']);
    assert.equal(two!.argv.at(-2), '019e0000-aaaa-7000-8000-000000000001');
    assert.equal(two!.stdin, 'Tiếp');
    assert.equal(events.filter((e) => e.kind === 'init').length, 1);
    proc.abort();
  });

  it('queues sendUser so turns never overlap', async () => {
    const { proc, until, fake } = await start([[{ say: 'a' }, { done: true }], [{ say: 'b' }, { done: true }]]);
    proc.sendUser('một');
    proc.sendUser('hai');
    await until(2);
    assert.deepEqual(fake.invocations().map((i) => i.stdin), ['một', 'hai']);
    proc.abort();
  });

  it('reports abort and removes the temp dir', async () => {
    const { proc, exited } = await start([]);
    const dir = proc.workDir;
    assert.ok(existsSync(join(dir, 'AGENTS.md')));
    proc.abort();
    assert.deepEqual(await exited, { code: null, reason: 'abort' });
    assert.equal(proc.alive, false);
    assert.equal(existsSync(dir), false);
    assert.throws(() => proc.sendUser('x'));
  });

  it('keeps the session alive after a failed turn but flags authentication failures', async () => {
    const { proc, events, until } = await start([[{ fail: 'unexpected status 401 Unauthorized' }]]);
    proc.sendUser('x');
    await until(1);
    assert.ok(events.some((e) => e.kind === 'result' && !e.ok && e.authError));
    assert.equal(proc.alive, true);
    proc.abort();
  });

  it('ends the session when the child dies without finishing its turn', async () => {
    const { proc, exited } = await start([[{ stderr: 'boom' }, { exit: 3 }]]);
    proc.sendUser('x');
    assert.deepEqual(await exited, { code: 3, reason: 'exit' });
    assert.match(proc.stderrTail, /boom/);
  });

  it('ends a turn that never finishes at the turn timeout', async () => {
    const { proc, exited } = await start([[{ hang: true }]], { turnTimeoutMs: 300 });
    proc.sendUser('x');
    assert.equal((await exited).reason, 'turn-timeout');
  });

  it('does not run the turn timer while a tool waits for the learner', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { proc, until, exits } = await start(
      [[{ call: { name: 'probe', args: {} } }, { done: true }]],
      { tools: [probeTool(() => gate.then(() => 'late'))], turnTimeoutMs: 300 }
    );
    proc.sendUser('x');
    await new Promise((r) => setTimeout(r, 900));
    assert.equal(exits.length, 0);
    release();
    await until(1);
    assert.equal(exits.length, 0);
    proc.abort();
  });

  it('ends an idle session', async () => {
    const { exited } = await start([], { idleMs: 200 });
    assert.equal((await exited).reason, 'idle');
  });
});

describe('CodexReadinessService', () => {
  const service = (state: { loggedIn: boolean }, overrides: Partial<ConstructorParameters<typeof CodexReadinessService>[0]> = {}) => {
    const fake = fakeCodexAuthCli(state);
    return new CodexReadinessService({ enabled: true, bin: fake.bin, binArgs: fake.binArgs, minVersion: '0.163.0', env: { PATH: process.env.PATH }, ...overrides });
  };
  it('is disabled, not installed, outdated, unauthenticated or ready', async () => {
    assert.equal((await service({ loggedIn: true }, { enabled: false }).get()).status, 'disabled');
    assert.equal((await service({ loggedIn: true }, { bin: '/no/such/codex', binArgs: [] }).get()).status, 'not-installed');
    assert.equal((await service({ loggedIn: true }, { minVersion: '0.200.0' }).get()).status, 'update-required');
    assert.equal((await service({ loggedIn: false }).get()).status, 'not-authenticated');
    const ready = await service({ loggedIn: true }).get();
    assert.equal(ready.status, 'ready');
    assert.equal(ready.version, '0.163.0');
  });
  it('trusts OPENAI_API_KEY without asking the CLI and caches until invalidated', async () => {
    const keyed = await service({ loggedIn: false }, { env: { PATH: process.env.PATH, OPENAI_API_KEY: 'k' } }).get();
    assert.deepEqual([keyed.status, keyed.authSource], ['ready', 'api-key']);
    const fake = fakeCodexAuthCli({ loggedIn: false });
    const cached = new CodexReadinessService({ enabled: true, bin: fake.bin, binArgs: fake.binArgs, minVersion: '0.163.0', env: { PATH: process.env.PATH } });
    assert.equal((await cached.get()).status, 'not-authenticated');
    await new CodexLoginService({ bin: fake.bin, binArgs: fake.binArgs, env: { PATH: process.env.PATH } }).status();
    cached.invalidate();
    assert.equal((await cached.get(true)).status, 'not-authenticated');
  });
});

describe('CodexLoginService', () => {
  const login = (state: Parameters<typeof fakeCodexAuthCli>[0], env: NodeJS.ProcessEnv = {}, onChange?: () => void) => {
    const fake = fakeCodexAuthCli(state);
    return { fake, login: new CodexLoginService({ bin: fake.bin, binArgs: fake.binArgs, env: { PATH: process.env.PATH, ...env }, urlTimeoutMs: 3000, onChange }) };
  };
  const code = (error: unknown) => (error as { getResponse(): { code: string } }).getResponse().code;

  it('reads the login status', async () => {
    assert.deepEqual(await login({ loggedIn: true }).login.status(), { loggedIn: true });
    assert.deepEqual(await login({ loggedIn: false }).login.status(), { loggedIn: false });
  });

  it('shows the URL and one-time code, then signs in when the CLI exits 0', async () => {
    let changed = 0;
    const { login: service, fake } = login({ loggedIn: false }, { OPENAI_API_KEY: '' }, () => changed++);
    const ticket = await service.start();
    assert.equal(ticket.url, 'https://auth.openai.com/codex/device');
    assert.equal(ticket.userCode, 'ABCD-12345');
    assert.equal((await service.start()).loginId, ticket.loginId);
    assert.equal((service as { submitCode?: unknown }).submitCode, undefined);
    for (let i = 0; i < 100 && service.current(); i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(service.current(), null);
    assert.equal(fake.state().loggedIn, true);
    assert.equal(changed, 1);
  });

  it('cancels a login in progress', async () => {
    const { login: service, fake } = login({ loggedIn: false });
    const ticket = await service.start();
    service.cancel(ticket.loginId);
    assert.equal(service.current(), null);
    await new Promise((r) => setTimeout(r, 600));
    assert.equal(fake.state().loggedIn, false);
  });

  it('fails when the CLI gives no code', async () => {
    const { login: service } = login({ loggedIn: false, mode: 'no-url' }, {});
    const short = new CodexLoginService({ ...(service as unknown as { options: ConstructorParameters<typeof CodexLoginService>[0] }).options, urlTimeoutMs: 300 });
    await assert.rejects(short.start(), (error) => code(error) === 'CODEX_LOGIN_FAILED');
  });

  it('logs out through the CLI and refuses to log in when OPENAI_API_KEY is the auth source', async () => {
    const { login: service, fake } = login({ loggedIn: true });
    await service.logout();
    assert.equal(fake.state().loggedIn, false);
    const keyed = login({ loggedIn: false }, { OPENAI_API_KEY: 'k' }).login;
    assert.deepEqual(await keyed.status(), { loggedIn: true });
    assert.throws(() => keyed.start(), (error) => code(error) === 'CODEX_LOGIN_NOT_NEEDED');
  });
});

describe('CodexTutorRuntime', () => {
  it('describes itself and starts a process', async () => {
    const fake = fakeCodexCli([[{ say: 'hi' }, { done: true }]]);
    const readiness = new CodexReadinessService({ enabled: false, bin: 'codex', minVersion: '0.163.0', env: {} });
    const runtime = new CodexTutorRuntime({
      enabled: true, bin: 'codex', model: '', env: { PATH: process.env.PATH }, readiness, login: {} as never, launch: () => ({ bin: fake.bin, binArgs: fake.binArgs })
    });
    assert.deepEqual([runtime.id, runtime.label, runtime.toolPrefix, runtime.defaultModel(), runtime.models(), runtime.authSource()], ['CODEX_CLI', 'Codex', 'mcp__studysnap__', '', [], 'cli-login']);
    const events: CliEvent[] = [];
    const proc = await runtime.start({ model: '', systemPrompt: 's', tools: [], turnTimeoutMs: 5000, idleMs: 5000, onEvent: (e) => events.push(e), onExit: () => undefined });
    proc.sendUser('x');
    for (let i = 0; i < 100 && !events.some((e) => e.kind === 'result'); i++) await new Promise((r) => setTimeout(r, 25));
    assert.ok(events.some((e) => e.kind === 'result' && e.ok));
    proc.abort();
  });
});
