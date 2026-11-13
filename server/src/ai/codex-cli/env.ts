import type { ClaudeAuthSource } from '../claude-cli/child-env';

/** The token the loopback MCP bridge expects; read by Codex from this variable (`bearer_token_env_var`). */
export const MCP_TOKEN_ENV = 'STUDYSNAP_MCP_TOKEN';

// Only what the CLI needs to run and authenticate; server secrets never reach the child.
const ALLOWED = ['PATH', 'HOME', 'LANG', 'CODEX_HOME', 'SSL_CERT_FILE', 'HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY'];

/** `codex exec` reads CODEX_API_KEY; the server's own variable is OPENAI_API_KEY. */
export function buildCodexEnv(source: NodeJS.ProcessEnv, extra: Record<string, string> = {}): Record<string, string> {
  const env: Record<string, string> = {};
  for (const name of ALLOWED) {
    const value = source[name];
    if (value) env[name] = value;
  }
  if (source.OPENAI_API_KEY) env.CODEX_API_KEY = source.OPENAI_API_KEY;
  return { ...env, ...extra };
}

export function codexAuthSource(env: NodeJS.ProcessEnv): ClaudeAuthSource {
  return env.OPENAI_API_KEY ? 'api-key' : 'cli-login';
}
