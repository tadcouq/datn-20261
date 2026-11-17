import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildClaudeArgs, buildMcpConfig } from './args';
import { buildChildEnv } from './child-env';
import { createEventMapper, type CliEvent } from './events';
import { startMcpBridge, type BridgeTool, type McpBridge } from './mcp-bridge';
import { NdjsonSplitter } from './ndjson';
import type { InlineImage } from '../tutor-runtime/types';

export type ExitReason = 'exit' | 'idle' | 'abort' | 'turn-timeout';
export interface ExitInfo { code: number | null; reason: ExitReason }

export interface ClaudeCliStartOptions {
  bin: string;
  /** Prepended before the claude arguments (tests run a fake CLI through `node`). */
  binArgs?: string[];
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
 * One `claude -p` child in stream-json mode with its own MCP bridge and temp dir. The turn
 * timer runs while Claude is generating and pauses while a tool handler waits (for the learner);
 * the idle timer ends a child that has been silent for `idleMs`.
 */
export class ClaudeCliProcess {
  private exitReason: ExitReason | null = null;
  private turnTimer: NodeJS.Timeout | null = null;
  private idleTimer: NodeJS.Timeout | null = null;
  private turnActive = false;
  private pendingTools = 0;
  private exited = false;
  stderrTail = '';

  private constructor(
    private readonly child: ChildProcessWithoutNullStreams,
    private readonly bridge: McpBridge,
    readonly workDir: string,
    private readonly options: ClaudeCliStartOptions
  ) {}

  static async start(options: ClaudeCliStartOptions): Promise<ClaudeCliProcess> {
    const workDir = mkdtempSync(join(tmpdir(), 'ss-claude-'));
    let instance: ClaudeCliProcess | null = null;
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
    let bridge: McpBridge;
    try {
      bridge = await startMcpBridge(tools);
      const systemPromptFile = join(workDir, 'system.md');
      const mcpConfigFile = join(workDir, 'mcp.json');
      writeFileSync(systemPromptFile, options.systemPrompt);
      writeFileSync(mcpConfigFile, JSON.stringify(buildMcpConfig({ url: bridge.url, token: bridge.token })));
      const child = spawn(options.bin, [...(options.binArgs ?? []), ...buildClaudeArgs({ model: options.model, systemPromptFile, mcpConfigFile })], {
        cwd: workDir,
        env: buildChildEnv(options.env),
        stdio: 'pipe'
      });
      instance = new ClaudeCliProcess(child, bridge, workDir, options);
      instance.wire();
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
    if (this.exited) throw new Error('claude process has exited');
    const content = [
      ...images.map((image) => ({ type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } })),
      { type: 'text', text }
    ];
    const line = { type: 'user', message: { role: 'user', content }, parent_tool_use_id: null };
    this.child.stdin.write(JSON.stringify(line) + '\n');
    this.turnActive = true;
    this.armTurnTimer();
    this.touch();
  }

  abort(): void {
    this.stop('abort');
  }

  private wire(): void {
    const splitter = new NdjsonSplitter();
    const map = createEventMapper();
    this.child.stdout.on('data', (chunk: Buffer) => {
      this.touch();
      for (const value of splitter.push(chunk)) {
        for (const event of map(value)) {
          if (event.kind === 'result') {
            this.turnActive = false;
            this.clearTurnTimer();
          }
          this.options.onEvent(event);
        }
      }
    });
    this.child.stderr.on('data', (chunk: Buffer) => {
      this.stderrTail = (this.stderrTail + chunk.toString()).slice(-STDERR_TAIL);
    });
    this.child.stdin.on('error', () => undefined);
    this.child.on('error', (error) => {
      this.stderrTail = (this.stderrTail + String(error.message)).slice(-STDERR_TAIL);
    });
    this.child.on('close', (code) => this.finish(code));
    this.touch();
  }

  private stop(reason: ExitReason): void {
    if (this.exited || this.exitReason) return;
    this.exitReason = reason;
    this.child.kill('SIGTERM');
    setTimeout(() => { if (!this.exited) this.child.kill('SIGKILL'); }, 3000).unref();
  }

  private finish(code: number | null): void {
    if (this.exited) return;
    this.exited = true;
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
    if (!this.turnActive || this.pendingTools > 0) return;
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
    this.armTurnTimer();
  }
}
