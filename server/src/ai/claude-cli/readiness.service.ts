import { execFile } from 'node:child_process';
import { authSourceOf, type ClaudeAuthSource } from './child-env';
import { ClaudeCliProcess } from './process';
import { compareVersions, parseCliVersion } from './version';

export type ReadinessStatus = 'disabled' | 'not-installed' | 'update-required' | 'not-authenticated' | 'error' | 'ready';

export interface Readiness {
  status: ReadinessStatus;
  version: string | null;
  minVersion: string;
  authSource: ClaudeAuthSource;
  checkedAt: string;
  message: string | null;
}

export interface ReadinessOptions {
  enabled: boolean;
  bin: string;
  binArgs?: string[];
  minVersion: string;
  model: string;
  probeTimeoutMs: number;
  env: NodeJS.ProcessEnv;
  /** stdout of `<bin> --version`, or null when the binary cannot be run. */
  runVersion?: (bin: string) => Promise<string | null>;
}

export const CLAUDE_READINESS_OPTIONS = Symbol('CLAUDE_READINESS_OPTIONS');
const CACHE_MS = 5 * 60 * 1000;
const VERSION_TIMEOUT_MS = 5000;

const defaultRunVersion = (bin: string) => new Promise<string | null>((resolve) => {
  execFile(bin, ['--version'], { timeout: VERSION_TIMEOUT_MS }, (error, stdout) => resolve(error ? null : stdout));
});

/** Whether the owner's `claude` CLI can serve the tutor: installed, recent enough, logged in, answering. */
export class ClaudeReadinessService {
  private cached: { value: Readiness; at: number } | null = null;
  private inflight: Promise<Readiness> | null = null;

  constructor(private readonly options: ReadinessOptions) {}

  get(force = false): Promise<Readiness> {
    if (!force && this.cached && Date.now() - this.cached.at < CACHE_MS) return Promise.resolve(this.cached.value);
    if (this.inflight) return this.inflight;
    this.inflight = this.check()
      .then((value) => {
        this.cached = { value, at: Date.now() };
        return value;
      })
      .finally(() => { this.inflight = null; });
    return this.inflight;
  }

  invalidate(): void {
    this.cached = null;
  }

  private async check(): Promise<Readiness> {
    const base = { version: null, minVersion: this.options.minVersion, authSource: authSourceOf(this.options.env), checkedAt: new Date().toISOString() };
    const verdict = (status: ReadinessStatus, message: string | null, version: string | null = null): Readiness =>
      ({ ...base, status, message, version });
    if (!this.options.enabled) return verdict('disabled', 'Claude Agent đang tắt (CLAUDE_AGENT_ENABLED=false).');
    const stdout = await (this.options.runVersion ?? defaultRunVersion)(this.options.bin);
    const version = stdout === null ? null : parseCliVersion(stdout);
    if (!version) return verdict('not-installed', 'Server chưa cài Claude Code CLI.');
    if (compareVersions(version, this.options.minVersion) < 0) {
      return verdict('update-required', `Cần Claude Code CLI ${this.options.minVersion} trở lên.`, version);
    }
    const probe = await this.probe();
    if (probe === 'ok') return verdict('ready', null, version);
    if (probe === 'auth') return verdict('not-authenticated', 'Server chưa đăng nhập Claude.', version);
    return verdict('error', probe, version);
  }

  /** One tiny headless turn with no tools: proves the login works, not just that the binary exists. */
  private async probe(): Promise<'ok' | 'auth' | string> {
    return new Promise((resolve) => {
      let settled = false;
      let child: ClaudeCliProcess | null = null;
      const done = (value: 'ok' | 'auth' | string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        child?.abort();
        resolve(value);
      };
      const timer = setTimeout(() => done('Claude không phản hồi khi kiểm tra.'), this.options.probeTimeoutMs);
      ClaudeCliProcess.start({
        bin: this.options.bin,
        binArgs: this.options.binArgs,
        model: this.options.model,
        systemPrompt: 'Trả lời đúng một từ: OK',
        tools: [],
        env: this.options.env,
        turnTimeoutMs: this.options.probeTimeoutMs,
        idleMs: this.options.probeTimeoutMs,
        onEvent: (event) => {
          if (event.kind !== 'result') return;
          done(event.ok ? 'ok' : event.authError ? 'auth' : (event.text || 'Claude trả về lỗi khi kiểm tra.').slice(0, 300));
        },
        onExit: (info) => done(`Claude CLI dừng khi kiểm tra (mã ${info.code ?? '?'}).${child?.stderrTail ? ' ' + child.stderrTail.slice(-200) : ''}`)
      }).then((started) => {
        child = started;
        if (settled) started.abort();
        else started.sendUser('OK?');
      }).catch((error: Error) => done(`Không chạy được Claude CLI: ${error.message}`));
    });
  }
}
