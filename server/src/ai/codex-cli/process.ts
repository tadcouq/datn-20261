import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { CliEvent } from '../claude-cli/events';
import { startMcpBridge, type BridgeTool, type McpBridge } from '../claude-cli/mcp-bridge';
import { NdjsonSplitter } from '../claude-cli/ndjson';
import type { ExitInfo, ExitReason } from '../claude-cli/process';
import { buildCodexArgs } from './args';
import { buildCodexEnv, MCP_TOKEN_ENV } from './env';
import { CodexEventMapper } from './events';
import type { InlineImage } from '../tutor-runtime/types';

export interface CodexCliStartOptions {
  bin: string;
  /** Prepended before the codex arguments (tests run a fake CLI through `node`). */
  binArgs?: string[];
  /** Empty = the CLI's default model. */
  model: string;
  systemPrompt: string;
  tools: BridgeTool[];
  env: NodeJS.ProcessEnv;
  turnTimeoutMs: number;
  idleMs: number;
  onEvent(event: CliEvent): void;
  onExit(info: ExitInfo): void;
}

const STDERR_TAIL = 2048;

/**
 * A Codex tutor session: one `codex exec` child per turn (`exec resume <thread>` after the first), all
 * sharing one MCP bridge and one temp dir that holds AGENTS.md. Turns are queued so they never overlap. The
 * session stays alive between turns and ends on abort, idle timeout, a turn timeout or a child that dies
 * without finishing its turn. Timers follow ClaudeCliProcess: the turn timer pauses while a tool waits.
 */
export class CodexCliProcess {
  private exitReason: ExitReason | null = null;
  private turnTimer: NodeJS.Timeout | null = null;
  private idleTimer: NodeJS.Timeout | null = null;
  private child: ChildProcessWithoutNullStreams | null = null;
  private readonly queue: string[] = [];
  private readonly mapper = new CodexEventMapper();
  private pendingTools = 0;
  private exited = false;
  stderrTail = '';

  private constructor(
    private readonly bridge: McpBridge,
    readonly workDir: string,
    private readonly options: CodexCliStartOptions
  ) {}

  static async start(options: CodexCliStartOptions): Promise<CodexCliProcess> {
    const workDir = mkdtempSync(join(tmpdir(), 'ss-codex-'));
    let instance: CodexCliProcess | null = null;
    const tools = options.tools.map((tool): BridgeTool => ({
      ...tool,
      handle: async (args, meta) => {
        instance?.toolStarted();
        try {
          return await tool.handle(args, meta);
        } finally {
          instance?.toolFinished();
        }
      }
    }));
    try {
      const bridge = await startMcpBridge(tools);
      writeFileSync(join(workDir, 'AGENTS.md'), options.systemPrompt);
      instance = new CodexCliProcess(bridge, workDir, options);
      instance.touch();
      return instance;
    } catch (error) {
      rmSync(workDir, { recursive: true, force: true });
      throw error;
    }
  }

  get alive(): boolean {
    return !this.exited;
  }

  sendUser(text: string, images: InlineImage[] = []): void {
    if (this.exited || this.exitReason) throw new Error('codex process has exited');
    if (images.length) throw new Error('codex runtime does not take images');
    this.queue.push(text);
    this.touch();
    this.next();
  }

  abort(): void {
    this.stop('abort');
  }

  private next(): void {
    if (this.child || this.exited || this.exitReason) return;
    const text = this.queue.shift();
    if (text === undefined) return;
    const { options } = this;
    const args = buildCodexArgs({ model: options.model, mcpUrl: this.bridge.url, threadId: this.mapper.threadId });
    const child = spawn(options.bin, [...(options.binArgs ?? []), ...args], {
      cwd: this.workDir,
      env: buildCodexEnv(options.env, { [MCP_TOKEN_ENV]: this.bridge.token }),
      stdio: 'pipe'
    });
    this.child = child;
    let resultSeen = false;
    const splitter = new NdjsonSplitter();
    child.stdout.on('data', (chunk: Buffer) => {
      this.touch();
      for (const value of splitter.push(chunk)) {
        for (const event of this.mapper.map(value)) {
          if (event.kind === 'result') {
            resultSeen = true;
            this.clearTurnTimer();
          }
          options.onEvent(event);
        }
      }
    });
    child.stderr.on('data', (chunk: Buffer) => {
      this.stderrTail = (this.stderrTail + chunk.toString()).slice(-STDERR_TAIL);
    });
    child.stdin.on('error', () => undefined);
    child.on('error', (error) => {
      this.stderrTail = (this.stderrTail + String(error.message)).slice(-STDERR_TAIL);
    });
    child.on('close', (code) => {
      this.child = null;
      this.clearTurnTimer();
      if (this.exitReason || !resultSeen) return this.finish(code);
      this.next();
    });
    child.stdin.end(text);
    this.armTurnTimer();
  }

  private stop(reason: ExitReason): void {
    if (this.exited || this.exitReason) return;
    this.exitReason = reason;
    const child = this.child;
    if (!child) return this.finish(null);
    child.kill('SIGTERM');
    setTimeout(() => { if (!this.exited) child.kill('SIGKILL'); }, 3000).unref();
  }

  private finish(code: number | null): void {
    if (this.exited) return;
    this.exited = true;
    this.queue.length = 0;
    this.clearTurnTimer();
    if (this.idleTimer) clearTimeout(this.idleTimer);
    void this.bridge.close();
    rmSync(this.workDir, { recursive: true, force: true });
    this.options.onExit({ code, reason: this.exitReason ?? 'exit' });
  }

  private touch(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.stop('idle'), this.options.idleMs);
    this.idleTimer.unref();
  }

  private armTurnTimer(): void {
    this.clearTurnTimer();
    if (!this.child || this.pendingTools > 0) return;
    this.turnTimer = setTimeout(() => this.stop('turn-timeout'), this.options.turnTimeoutMs);
    this.turnTimer.unref();
  }

  private clearTurnTimer(): void {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.turnTimer = null;
  }

  private toolStarted(): void {
    this.pendingTools++;
    this.clearTurnTimer();
  }

  private toolFinished(): void {
    this.pendingTools = Math.max(0, this.pendingTools - 1);
    this.touch();
    if (this.child) this.armTurnTimer();
  }
}
