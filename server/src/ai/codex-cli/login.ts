import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/domain.exception';
import { buildCodexEnv } from './env';
import type { RuntimeAuth, RuntimeLogin, RuntimeLoginTicket } from '../tutor-runtime/types';

export interface CodexLoginOptions {
  bin: string;
  binArgs?: string[];
  env: NodeJS.ProcessEnv;
  /** How long an unfinished device login stays open (Codex's own code lasts 15 minutes). */
  ttlMs?: number;
  /** How long to wait for the URL and code after spawning. */
  urlTimeoutMs?: number;
  /** Called when the login process exits 0 or the user logs out, so cached readiness is dropped. */
  onChange?: () => void;
}

interface ActiveLogin extends RuntimeLoginTicket {
  child: ChildProcessWithoutNullStreams;
  timer: NodeJS.Timeout;
}

const COMMAND_TIMEOUT_MS = 10_000;
const OUTPUT_LIMIT = 8_000;
const URL_PATTERN = /https:\/\/[^\s\u001b]+/;
// One-time device codes look like ABCD-12345.
const CODE_PATTERN = /\b[A-Z0-9]{4,}-[A-Z0-9]{4,}\b/;
// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g;

const failed = (message: string) => new DomainException(HttpStatus.BAD_GATEWAY, 'CODEX_LOGIN_FAILED', message);
const tail = (text: string) => text.replace(ANSI, '').trim().slice(-300);

/**
 * Drives `codex login --device-auth` headlessly: the CLI prints a URL and a one-time code, the admin opens
 * the URL on any device and types the code, and the CLI exits 0 once ChatGPT confirms (no code is pasted back).
 */
export class CodexLoginService implements RuntimeLogin {
  private active: ActiveLogin | null = null;
  private starting: Promise<RuntimeLoginTicket> | null = null;

  constructor(private readonly options: CodexLoginOptions) {}

  /** The CLI's own login (the `codex_home` volume); an API key in the environment means there is nothing to sign in to. */
  private env(): Record<string, string> {
    const env = buildCodexEnv({ ...this.options.env, OPENAI_API_KEY: undefined });
    env.BROWSER = '/bin/true';
    return env;
  }

  private args(...command: string[]): string[] {
    return [...(this.options.binArgs ?? []), ...command];
  }

  current(): RuntimeLoginTicket | null {
    const login = this.active;
    return login ? { loginId: login.loginId, url: login.url, userCode: login.userCode, expiresAt: login.expiresAt } : null;
  }

  /** Null when the CLI cannot be run. */
  status(): Promise<RuntimeAuth | null> {
    if (this.options.env.OPENAI_API_KEY) return Promise.resolve({ loggedIn: true });
    return new Promise((resolve) => {
      execFile(this.options.bin, this.args('login', 'status'), { env: this.env(), timeout: COMMAND_TIMEOUT_MS }, (error, stdout, stderr) => {
        if (error && typeof (error as { code?: unknown }).code !== 'number') return resolve(null);
        resolve({ loggedIn: !error && /logged in/i.test(`${stdout}${stderr}`) });
      });
    });
  }

  logout(): Promise<void> {
    return new Promise((resolve, reject) => {
      execFile(this.options.bin, this.args('logout'), { env: this.env(), timeout: COMMAND_TIMEOUT_MS }, (error, stdout, stderr) => {
        this.options.onChange?.();
        if (error) reject(failed(`Đăng xuất Codex thất bại. ${tail(String(stderr) || String(stdout))}`.trim()));
        else resolve();
      });
    });
  }

  start(): Promise<RuntimeLoginTicket> {
    if (this.options.env.OPENAI_API_KEY) {
      throw new DomainException(HttpStatus.CONFLICT, 'CODEX_LOGIN_NOT_NEEDED', 'Codex đang dùng OPENAI_API_KEY của server, không cần đăng nhập.');
    }
    const current = this.current();
    if (current) return Promise.resolve(current);
    this.starting ??= this.spawnLogin().finally(() => { this.starting = null; });
    return this.starting;
  }

  private spawnLogin(): Promise<RuntimeLoginTicket> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.options.bin, this.args('login', '--device-auth'), { env: this.env(), stdio: 'pipe' });
      let output = '';
      let settled = false;
      const fail = (message: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(urlTimer);
        child.kill('SIGKILL');
        reject(failed(message));
      };
      const urlTimer = setTimeout(() => fail(`Codex CLI không đưa ra URL và mã đăng nhập. ${tail(output)}`.trim()), this.options.urlTimeoutMs ?? 15_000);
      const collect = (chunk: Buffer) => {
        output = (output + chunk.toString('utf8')).slice(-OUTPUT_LIMIT);
        if (settled) return;
        const clean = output.replace(ANSI, '');
        const url = URL_PATTERN.exec(clean)?.[0];
        const userCode = CODE_PATTERN.exec(clean)?.[0];
        if (!url || !userCode) return;
        settled = true;
        clearTimeout(urlTimer);
        const ttlMs = this.options.ttlMs ?? 15 * 60_000;
        const loginId = randomUUID();
        const timer = setTimeout(() => this.cancel(loginId), ttlMs);
        this.active = { loginId, url, userCode, expiresAt: new Date(Date.now() + ttlMs).toISOString(), child, timer };
        resolve(this.current()!);
      };
      child.stdout.on('data', collect);
      child.stderr.on('data', collect);
      child.once('error', (error) => fail(`Không chạy được Codex CLI: ${error.message}`));
      child.once('close', (code) => {
        fail(`Codex CLI dừng trước khi đưa ra mã đăng nhập (mã ${code ?? '?'}). ${tail(output)}`.trim());
        if (this.active?.child === child) {
          this.clear();
          if (code === 0) this.options.onChange?.();
        }
      });
    });
  }

  cancel(loginId: string): void {
    if (this.active?.loginId === loginId) this.clear();
  }

  private clear(): void {
    const login = this.active;
    if (!login) return;
    this.active = null;
    clearTimeout(login.timer);
    if (login.child.exitCode === null && login.child.signalCode === null) login.child.kill('SIGKILL');
  }
}
