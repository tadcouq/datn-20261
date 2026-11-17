import type { CliEvent } from '../claude-cli/events';
import type { BridgeTool } from '../claude-cli/mcp-bridge';
import type { ExitInfo } from '../claude-cli/process';
import type { Readiness } from '../claude-cli/readiness.service';

export type TutorRuntimeId = 'CLAUDE_CLI' | 'CODEX_CLI' | 'AGY_CLI';
export const DEFAULT_RUNTIME_ID: TutorRuntimeId = 'CLAUDE_CLI';

export interface InlineImage { mediaType: 'image/jpeg' | 'image/png'; data: string }

export interface TutorRuntimeProcess {
  readonly alive: boolean;
  readonly stderrTail: string;
  sendUser(text: string, images?: InlineImage[]): void;
  abort(): void;
}

export interface TutorRuntimeStart {
  model: string;
  systemPrompt: string;
  tools: BridgeTool[];
  turnTimeoutMs: number;
  idleMs: number;
  onEvent(event: CliEvent): void;
  onExit(info: ExitInfo): void;
}

export interface RuntimeAuth { loggedIn: boolean; email?: string }
export interface RuntimeLoginTicket { loginId: string; url: string; userCode?: string; expiresAt: string }

/** Headless sign-in of the runtime's CLI on the server host, driven from the admin console. */
export interface RuntimeLogin {
  start(): Promise<RuntimeLoginTicket>;
  /** Absent for device-code flows that finish on their own. */
  submitCode?(loginId: string, code: string): Promise<RuntimeAuth>;
  cancel(loginId: string): void;
  logout(): Promise<void>;
  status(): Promise<RuntimeAuth | null>;
  current(): RuntimeLoginTicket | null;
}

export interface TutorRuntime {
  readonly id: TutorRuntimeId;
  readonly label: string;
  /** Prefix the CLI shows for the tutor tools (`mcp__studysnap__` for Claude); used in the nudge text. */
  readonly toolPrefix: string;
  enabled(): boolean;
  models(): string[];
  defaultModel(): string;
  readiness(force?: boolean): Promise<Readiness>;
  /** Drops the cached readiness (after login/logout or an auth failure). */
  invalidate(): void;
  start(options: TutorRuntimeStart): Promise<TutorRuntimeProcess>;
  /** How the CLI is authenticated on the host (`env-token`, `cli-login`, ...), for the admin console. */
  authSource?(): string | null;
  login?: RuntimeLogin;
}
