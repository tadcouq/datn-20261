import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/domain.exception';
import { buildChildEnv } from './child-env';

export interface ClaudeAuthStatus {
  loggedIn: boolean;
  authMethod?: string;
  email?: string;
  orgName?: string;
  subscriptionType?: string;
}

export interface ClaudeLoginOptions {
  bin: string;
  binArgs?: string[];
  env: NodeJS.ProcessEnv;
  /** How long an unfinished login stays open. */
  ttlMs?: number;
  /** How long to wait for the OAuth URL after spawning. */
  urlTimeoutMs?: number;
  /** How long to wait for the CLI to exit after the code is sent. */
  codeTimeoutMs?: number;
}

export interface ClaudeLoginTicket {
  loginId: string;
  url: string;
  expiresAt: string;
}

interface ActiveLogin extends ClaudeLoginTicket {
  child: ChildProcessWithoutNullStreams;
  output: string;
  exit: Promise<number | null>;
  timer: NodeJS.Timeout;
  submitting: boolean;
}

const COMMAND_TIMEOUT_MS = 10_000;
const OUTPUT_LIMIT = 8_000;
const URL_PATTERN = /https:\/\/\S+\/oauth\/authorize\?\S+/;
// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g;
const CODE_PATTERN = /^\S{1,512}$/;

const failed = (message: string) => new DomainException(HttpStatus.BAD_GATEWAY, 'CLAUDE_LOGIN_FAILED', message);
const tail = (text: string) => text.replace(ANSI, '').trim().slice(-300);

/**
 * Drives `claude auth login` headlessly so the admin can sign the server's CLI in from a browser:
 * the CLI prints an OAuth URL, the admin signs in and pastes the code shown on the callback page.
 */
export class ClaudeLoginService {
  private active: ActiveLogin | null = null;
  private starting: Promise<ClaudeLoginTicket> | null = null;

  constructor(private readonly options: ClaudeLoginOptions) {}

  /** The CLI's own login (the `claude_home` volume); env tokens are deliberately left out. */
  private env(): Record<string, string> {
    const env = buildChildEnv(this.options.env);
    delete env.ANTHROPIC_API_KEY;
    delete env.CLAUDE_CODE_OAUTH_TOKEN;
    env.BROWSER = '/bin/true';
    return env;
  }

  private args(...command: string[]): string[] {
    return [...(this.options.binArgs ?? []), 'auth', ...command];
  }

  current(): ClaudeLoginTicket | null {
    return this.active ? { loginId: this.active.loginId, url: this.active.url, expiresAt: this.active.expiresAt } : null;
  }

  /** Null when the CLI cannot be run or prints something unparseable. */
  authStatus(): Promise<ClaudeAuthStatus | null> {
    return new Promise((resolve) => {
      execFile(this.options.bin, this.args('status', '--json'), { env: this.env(), timeout: COMMAND_TIMEOUT_MS }, (_error, stdout) => {
        try {
          const parsed = JSON.parse(String(stdout)) as Record<string, unknown>;
          if (typeof parsed.loggedIn !== 'boolean') return resolve(null);
          const pick = (key: string) => (typeof parsed[key] === 'string' ? { [key]: parsed[key] as string } : {});
          resolve({ loggedIn: parsed.loggedIn, ...pick('authMethod'), ...pick('email'), ...pick('orgName'), ...pick('subscriptionType') });
        } catch {
          resolve(null);
        }
      });
    });
  }

  logout(): Promise<void> {
    return new Promise((resolve, reject) => {
      execFile(this.options.bin, this.args('logout'), { env: this.env(), timeout: COMMAND_TIMEOUT_MS }, (error, stdout, stderr) => {
        if (error) reject(failed(`Đăng xuất Claude thất bại. ${tail(String(stderr) || String(stdout))}`.trim()));
        else resolve();
      });
    });
  }

  /** Starts `claude auth login`, or returns the one already waiting for a code. */
  start(): Promise<ClaudeLoginTicket> {
    const current = this.current();
    if (current) return Promise.resolve(current);
    this.starting ??= this.spawnLogin().finally(() => { this.starting = null; });
    return this.starting;
  }

  private spawnLogin(): Promise<ClaudeLoginTicket> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.options.bin, this.args('login', '--claudeai'), { env: this.env(), stdio: 'pipe' });
      let output = '';
      let settled = false;
      const exit = new Promise<number | null>((done) => child.once('close', (exitCode) => done(exitCode)));
      const fail = (message: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(urlTimer);
        child.kill('SIGKILL');
        reject(failed(message));
      };
      const urlTimer = setTimeout(() => fail(`Claude CLI không đưa ra URL đăng nhập. ${tail(output)}`.trim()), this.options.urlTimeoutMs ?? 15_000);
      const collect = (chunk: Buffer) => {
        output = (output + chunk.toString('utf8')).slice(-OUTPUT_LIMIT);
        if (this.active?.child === child) this.active.output = output;
        const url = output.replace(ANSI, '').match(URL_PATTERN)?.[0];
        if (!url || settled) return;
        settled = true;
        clearTimeout(urlTimer);
        const ttlMs = this.options.ttlMs ?? 10 * 60_000;
        const loginId = randomUUID();
        const timer = setTimeout(() => this.cancel(loginId), ttlMs);
        this.active = { loginId, url, expiresAt: new Date(Date.now() + ttlMs).toISOString(), child, output, exit, timer, submitting: false };
        resolve(this.current()!);
      };
      child.stdout.on('data', collect);
      child.stderr.on('data', collect);
      child.once('error', (error) => fail(`Không chạy được Claude CLI: ${error.message}`));
      void exit.then((exitCode) => {
        fail(`Claude CLI dừng trước khi đưa ra URL (mã ${exitCode ?? '?'}). ${tail(output)}`.trim());
        if (this.active?.child === child && !this.active.submitting) this.clear();
      });
    });
  }

  /** Sends the pasted code; resolves with the new auth status once the CLI accepts it. */
  async submitCode(loginId: string, rawCode: string): Promise<ClaudeAuthStatus> {
    const login = this.active;
    if (!login || login.loginId !== loginId) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'CLAUDE_LOGIN_NOT_FOUND', 'Phiên đăng nhập Claude đã hết hạn, hãy bắt đầu lại.');
    }
    const code = rawCode.trim();
    if (!CODE_PATTERN.test(code)) {
      throw new DomainException(HttpStatus.UNPROCESSABLE_ENTITY, 'CLAUDE_LOGIN_CODE_INVALID', 'Mã đăng nhập không hợp lệ.');
    }
    if (login.submitting) throw new DomainException(HttpStatus.CONFLICT, 'CLAUDE_LOGIN_BUSY', 'Đang gửi mã đăng nhập.');
    login.submitting = true;
    const before = login.output.length;
    login.child.stdin.write(code + '\n');
    let waitTimer: NodeJS.Timeout | undefined;
    const exitCode = await Promise.race([
      login.exit,
      new Promise<'timeout'>((resolve) => { waitTimer = setTimeout(() => resolve('timeout'), this.options.codeTimeoutMs ?? 60_000); })
    ]).finally(() => clearTimeout(waitTimer));
    const after = tail(login.output.slice(before));
    this.clear();
    if (exitCode !== 0) {
      const reason = exitCode === 'timeout' ? 'Claude CLI không chấp nhận mã.' : `Claude CLI báo lỗi (mã ${exitCode ?? '?'}).`;
      throw failed(`${reason} Mã có thể sai hoặc đã hết hạn, hãy đăng nhập lại. ${after}`.trim());
    }
    const status = await this.authStatus();
    if (!status?.loggedIn) throw failed('Claude CLI đã thoát nhưng vẫn chưa đăng nhập.');
    return status;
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
