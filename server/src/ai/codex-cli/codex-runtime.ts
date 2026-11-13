import type { Readiness } from '../claude-cli/readiness.service';
import type { RuntimeLogin, TutorRuntime, TutorRuntimeProcess, TutorRuntimeStart } from '../tutor-runtime/types';
import { codexAuthSource } from './env';
import { CodexCliProcess } from './process';

export interface CodexTutorRuntimeOptions {
  enabled: boolean;
  bin: string;
  /** Empty = the CLI's own default model. */
  model: string;
  env: NodeJS.ProcessEnv;
  readiness: { get(force?: boolean): Promise<Readiness>; invalidate(): void };
  login: RuntimeLogin;
  /** Tests run a fake CLI: resolves the binary for each start. */
  launch?: () => { bin: string; binArgs?: string[] };
}

/** The host's `codex exec` CLI as a tutor runtime: one process per turn, MCP tools served by the loopback bridge. */
export class CodexTutorRuntime implements TutorRuntime {
  readonly id = 'CODEX_CLI' as const;
  readonly label = 'Codex';
  readonly toolPrefix = 'mcp__studysnap__';
  readonly login: RuntimeLogin;

  constructor(private readonly options: CodexTutorRuntimeOptions) {
    this.login = options.login;
  }

  enabled(): boolean { return this.options.enabled; }
  models(): string[] { return this.options.model ? [this.options.model] : []; }
  defaultModel(): string { return this.options.model; }
  readiness(force?: boolean): Promise<Readiness> { return this.options.readiness.get(force); }
  invalidate(): void { this.options.readiness.invalidate(); }
  authSource(): string { return codexAuthSource(this.options.env); }

  start(start: TutorRuntimeStart): Promise<TutorRuntimeProcess> {
    const launch = this.options.launch?.() ?? { bin: this.options.bin };
    return CodexCliProcess.start({ ...start, ...launch, env: this.options.env });
  }
}
