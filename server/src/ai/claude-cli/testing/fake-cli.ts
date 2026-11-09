import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type FakeStep =
  | { expectUser: true }
  | { say: string }
  | { call: { name: string; args: unknown } }
  | { usage: { input?: number; output?: number; cacheWrite?: number; cacheRead?: number } }
  | { result: { text?: string; costUsd?: number } }
  | { authFail: true }
  | { exit: number }
  | { stderr: string }
  | { hang: true };

/** `bin` + `binArgs` that run fake-claude.mjs with the given script; `stdinLog` collects what it received. */
export function fakeCli(steps: FakeStep[]): { bin: string; binArgs: string[]; stdinLog: string } {
  const dir = mkdtempSync(join(tmpdir(), 'ss-fake-claude-'));
  const script = join(dir, 'script.json');
  const stdinLog = join(dir, 'stdin.log');
  writeFileSync(script, JSON.stringify(steps));
  writeFileSync(stdinLog, '');
  return { bin: process.execPath, binArgs: [join(__dirname, 'fake-claude.mjs'), script, stdinLog], stdinLog };
}

export type FakeAuthState = { loggedIn: boolean; mode?: 'no-url' | 'reprompt'; sawToken?: boolean; browser?: string | null };

/** `bin` + `binArgs` that run fake-claude-auth.mjs; `state()` reads back what the fake saw and stored. */
export function fakeAuthCli(initial: FakeAuthState): { bin: string; binArgs: string[]; state: () => FakeAuthState } {
  const dir = mkdtempSync(join(tmpdir(), 'ss-fake-claude-auth-'));
  const statePath = join(dir, 'state.json');
  writeFileSync(statePath, JSON.stringify(initial));
  return {
    bin: process.execPath,
    binArgs: [join(__dirname, 'fake-claude-auth.mjs'), statePath],
    state: () => JSON.parse(readFileSync(statePath, 'utf8')) as FakeAuthState
  };
}
