import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type FakeStep =
  | { expectUser: true }
  | { say: string }
  | { call: { name: string; args: unknown } }
  | { result: { text?: string } }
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
