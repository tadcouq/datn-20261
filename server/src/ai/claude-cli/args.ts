export const MCP_SERVER_NAME = 'studysnap';
export const TOOL_PREFIX = `mcp__${MCP_SERVER_NAME}__`;
/** A tool call may wait for the learner; the CLI must not give up before the session idles out. */
const MCP_TOOL_TIMEOUT_MS = 30 * 60 * 1000;

/**
 * Headless stream-json run with every Claude Code built-in turned off: no tools but the
 * loopback MCP bridge, no hooks, no slash commands, no CLAUDE.md, no saved sessions.
 * `--bare` is deliberately absent: it only accepts ANTHROPIC_API_KEY, not the owner's CLI login.
 */
export function buildClaudeArgs(options: { model: string; systemPromptFile: string; mcpConfigFile: string }): string[] {
  return [
    '-p',
    '--input-format', 'stream-json',
    '--output-format', 'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--model', options.model,
    '--system-prompt-file', options.systemPromptFile,
    '--tools', '',
    '--strict-mcp-config',
    '--mcp-config', options.mcpConfigFile,
    '--allowedTools', `${TOOL_PREFIX}*`,
    '--permission-mode', 'dontAsk',
    '--permission-prompts', 'none',
    '--setting-sources', 'user',
    '--settings', JSON.stringify({ disableAllHooks: true }),
    '--disable-slash-commands',
    '--no-session-persistence'
  ];
}

export function buildMcpConfig(options: { url: string; token: string }) {
  return {
    mcpServers: {
      [MCP_SERVER_NAME]: {
        type: 'http',
        url: options.url,
        headers: { Authorization: `Bearer ${options.token}` },
        timeout: MCP_TOOL_TIMEOUT_MS,
        alwaysLoad: true
      }
    }
  };
}
