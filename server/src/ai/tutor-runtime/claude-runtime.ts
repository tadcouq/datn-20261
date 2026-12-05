import { authSourceOf } from '../claude-cli/child-env';
import type { ClaudeAuthStatus, ClaudeLoginService } from '../claude-cli/login';
import { ClaudeCliProcess } from '../claude-cli/process';
import type { Readiness } from '../claude-cli/readiness.service';
import type { RuntimeLogin, TutorRuntime, TutorRuntimeProcess, TutorRuntimeStart } from './types';

export interface ClaudeTutorRuntimeOptions {
  enabled: boolean;
  bin: string;
  defaultModel: string;
  env: NodeJS.ProcessEnv;
  readiness: { get(force?: boolean): Promise<Readiness>; invalidate(): void };
  login: Pick<ClaudeLoginService, 'start' | 'submitCode' | 'cancel' | 'logout' | 'authStatus' | 'current'>;
  /** Tests run a fake CLI: resolves the binary for each start. */
  launch?: () => { bin: string; binArgs?: string[] };
}

/** The server's `claude -p` CLI as a tutor runtime; wraps the existing process, readiness and login code unchanged. */
export class ClaudeTutorRuntime implements TutorRuntime {
  readonly id = 'CLAUDE_CLI' as const;
  readonly label = 'Claude Agent';
  readonly toolPrefix = 'mcp__studysnap__';
  readonly login: RuntimeLogin;

  constructor(private readonly options: ClaudeTutorRuntimeOptions) {
    const login = options.login;
    this.login = {
      start: () => login.start(),
      submitCode: (loginId, code) => login.submitCode(loginId, code),
      cancel: (loginId) => login.cancel(loginId),
      logout: () => login.logout(),
      status: (): Promise<ClaudeAuthStatus | null> => login.authStatus(),
      current: () => login.current()
    };
  }

  enabled(): boolean { return this.options.enabled; }
  models(): string[] { return ['sonnet', 'opus', 'haiku']; }
  defaultModel(): string { return this.options.defaultModel; }
  readiness(force?: boolean): Promise<Readiness> { return this.options.readiness.get(force); }
  invalidate(): void { this.options.readiness.invalidate(); }
  authSource(): string { return authSourceOf(this.options.env); }

  start(start: TutorRuntimeStart): Promise<TutorRuntimeProcess> {
    const launch = this.options.launch?.() ?? { bin: this.options.bin };
    return ClaudeCliProcess.start({ ...start, ...launch, env: this.options.env });
  }
}
