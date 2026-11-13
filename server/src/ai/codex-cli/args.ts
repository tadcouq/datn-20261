import { MCP_SERVER_NAME } from '../claude-cli/args';
import { MCP_TOKEN_ENV } from './env';

/** A tool call may wait for the learner; the CLI must not give up before the session idles out. */
const MCP_TOOL_TIMEOUT_SEC = 30 * 60;

/**
 * Codex built-ins that give the model a shell, files, browsers, other agents or plugins. `code_mode_host`
 * stays on: with it off Codex cannot reach MCP tools at all (spike, 0.163.0).
 */
const DISABLED_FEATURES = [
  'shell_tool', 'unified_exec', 'apps', 'plugins', 'remote_plugin', 'browser_use', 'browser_use_external', 'computer_use',
  'image_generation', 'multi_agent', 'goals', 'view_image', 'tool_suggest', 'skill_search', 'sleep_tool', 'in_app_browser', 'hooks'
];

const toml = (value: string) => JSON.stringify(value);

/**
 * One headless `codex exec --json` turn. The working directory (set by the caller, it holds AGENTS.md)
 * is the only place Codex looks; the user's config.toml is ignored (auth still comes from CODEX_HOME),
 * shell and the other built-ins are off, the sandbox is read-only, and the bridge's tools are pre-approved.
 * A follow-up turn is `exec resume <thread>`, which has no `-C`; the prompt is read from stdin (`-`).
 */
export function buildCodexArgs(options: { model: string; mcpUrl: string; threadId: string | null }): string[] {
  const server = `mcp_servers.${MCP_SERVER_NAME}`;
  return [
    'exec',
    ...(options.threadId ? ['resume'] : []),
    '--json',
    '--skip-git-repo-check',
    '--ignore-user-config',
    '--ignore-rules',
    ...DISABLED_FEATURES.flatMap((feature) => ['--disable', feature]),
    ...(options.model ? ['-m', options.model] : []),
    '-c', `${server}.url=${toml(options.mcpUrl)}`,
    '-c', `${server}.bearer_token_env_var=${toml(MCP_TOKEN_ENV)}`,
    '-c', `${server}.tool_timeout_sec=${MCP_TOOL_TIMEOUT_SEC}`,
    '-c', `${server}.default_tools_approval_mode="approve"`,
    '-c', 'sandbox_mode="read-only"',
    '-c', 'approval_policy="never"',
    '-c', 'web_search="disabled"',
    ...(options.threadId ? [options.threadId] : []),
    '-'
  ];
}
