export type ClaudeAuthSource = 'api-key' | 'oauth-token' | 'cli-login';

// Only what the CLI needs to run and authenticate; server secrets never reach the child.
const ALLOWED = ['PATH', 'HOME', 'LANG', 'CLAUDE_CONFIG_DIR','ANTHROPIC_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN', 'HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY'];

export function buildChildEnv(source: NodeJS.ProcessEnv): Record<string, string> {
  const env: Record<string, string> = {};
  for (const name of ALLOWED) {
    const value = source[name];
    if (value) env[name] = value;
  }
  env.CLAUDE_CODE_DISABLE_CLAUDE_MDS = '1';
  return env;
}

export function authSourceOf(env: NodeJS.ProcessEnv): ClaudeAuthSource {
  if (env.ANTHROPIC_API_KEY) return 'api-key';
  if (env.CLAUDE_CODE_OAUTH_TOKEN) return 'oauth-token';
  return 'cli-login';
}
