import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type FakeCodexStep =
  | { say: string }
  | { call: { name: string; args: unknown } }
  | { done: true }
  | { fail: string }
  | { stderr: string }
  | { exit: number }
  | { hang: true };

export interface FakeCodexInvocation { argv: string[]; stdin: string; token: string | null; apiKey: string | null; cwd: string; agents: string | null }

/** `bin` + `binArgs` that run fake-codex.mjs; each spawned turn plays the next entry of `turns`. */
export function fakeCodexCli(turns: FakeCodexStep[][]): { bin: string; binArgs: string[]; invocations: () => FakeCodexInvocation[] } {
  const dir = mkdtempSync(join(tmpdir(), 'ss-fake-codex-'));
  const script = join(dir, 'script.json');
  const log = join(dir, 'log.jsonl');
  writeFileSync(script, JSON.stringify(turns));
  writeFileSync(log, '');
  return {
    bin: process.execPath,
    binArgs: [join(__dirname, 'fake-codex.mjs'), script, log, join(dir, 'counter')],
    invocations: () => readFileSync(log, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as FakeCodexInvocation)
  };
}

export type FakeCodexAuthState = { loggedIn: boolean; mode?: 'no-url' | 'fail'; sawApiKey?: boolean };

/** `bin` + `binArgs` that run fake-codex-auth.mjs (`login status`, `login --device-auth`, `logout`). */
export function fakeCodexAuthCli(initial: FakeCodexAuthState): { bin: string; binArgs: string[]; state: () => FakeCodexAuthState } {
  const dir = mkdtempSync(join(tmpdir(), 'ss-fake-codex-auth-'));
  const statePath = join(dir, 'state.json');
  writeFileSync(statePath, JSON.stringify(initial));
  return {
    bin: process.execPath,
    binArgs: [join(__dirname, 'fake-codex-auth.mjs'), statePath],
    state: () => JSON.parse(readFileSync(statePath, 'utf8')) as FakeCodexAuthState
  };
}
