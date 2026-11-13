import { execFile } from 'node:child_process';
import type { Readiness, ReadinessStatus } from '../claude-cli/readiness.service';
import { compareVersions, parseCliVersion } from '../claude-cli/version';
import { buildCodexEnv, codexAuthSource } from './env';

export interface CodexReadinessOptions {
  enabled: boolean;
  bin: string;
  binArgs?: string[];
  minVersion: string;
  env: NodeJS.ProcessEnv;
}

const CACHE_MS = 5 * 60 * 1000;
const COMMAND_TIMEOUT_MS = 8000;

function run(bin: string, args: string[], env: NodeJS.ProcessEnv): Promise<{ ok: boolean; output: string } | null> {
  return new Promise((resolve) => {
    execFile(bin, args, { env: buildCodexEnv(env), timeout: COMMAND_TIMEOUT_MS }, (error, stdout, stderr) => {
      // A missing binary has no exit code; a non-zero exit ("Not logged in") still ran.
      if (error && typeof (error as { code?: unknown }).code !== 'number') resolve(null);
      else resolve({ ok: !error, output: `${stdout}${stderr}` });
    });
  });
}

/** Whether the host's `codex` CLI can serve the tutor: installed, recent enough, logged in (no paid probe turn). */
export class CodexReadinessService {
  private cached: { value: Readiness; at: number } | null = null;
  private inflight: Promise<Readiness> | null = null;

  constructor(private readonly options: CodexReadinessOptions) {}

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
    const { options } = this;
    const base = { minVersion: options.minVersion, authSource: codexAuthSource(options.env), checkedAt: new Date().toISOString() };
    const verdict = (status: ReadinessStatus, message: string | null, version: string | null = null): Readiness => ({ ...base, status, message, version });
    if (!options.enabled) return verdict('disabled', 'Codex đang tắt (CODEX_AGENT_ENABLED=false).');
    const versionRun = await run(options.bin, [...(options.binArgs ?? []), '--version'], options.env);
    const version = versionRun?.ok ? parseCliVersion(versionRun.output) : null;
    if (!version) return verdict('not-installed', 'Server chưa cài Codex CLI.');
    if (compareVersions(version, options.minVersion) < 0) return verdict('update-required', `Cần Codex CLI ${options.minVersion} trở lên.`, version);
    if (base.authSource === 'api-key') return verdict('ready', null, version);
    const status = await run(options.bin, [...(options.binArgs ?? []), 'login', 'status'], options.env);
    if (!status) return verdict('error', 'Không chạy được Codex CLI.', version);
    return status.ok ? verdict('ready', null, version) : verdict('not-authenticated', 'Server chưa đăng nhập Codex.', version);
  }
}
