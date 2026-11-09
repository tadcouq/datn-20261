import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { authSourceOf, buildChildEnv } from './child-env';
import { buildClaudeArgs, buildMcpConfig, TOOL_PREFIX } from './args';
import { compareVersions, parseCliVersion } from './version';

describe('claude CLI version', () => {
  it('reads the semver from `claude --version`', () => {
    assert.equal(parseCliVersion('2.1.311 (Claude Code)\n'), '2.1.311');
    assert.equal(parseCliVersion('no version here'), null);
  });

  it('compares numerically, not lexically', () => {
    assert.equal(compareVersions('2.1.311', '2.1.300'), 1);
    assert.equal(compareVersions('2.1.30', '2.1.300'), -1);
    assert.equal(compareVersions('2.1.300', '2.1.300'), 0);
    assert.equal(compareVersions('3.0.0', '2.9.999'), 1);
  });
});

describe('claude CLI arguments', () => {
  const args = buildClaudeArgs({ model: 'sonnet', systemPromptFile: '/t/system.md', mcpConfigFile: '/t/mcp.json' });
  const after = (flag: string): string => args[args.indexOf(flag) + 1] ?? '';

  it('runs headless with stream-json in and out', () => {
    assert.ok(args.includes('-p'));
    assert.equal(after('--input-format'), 'stream-json');
    assert.equal(after('--output-format'), 'stream-json');
    assert.ok(args.includes('--include-partial-messages'));
    assert.ok(args.includes('--verbose'));
    assert.equal(after('--model'), 'sonnet');
    assert.equal(after('--system-prompt-file'), '/t/system.md');
    assert.equal(after('--mcp-config'), '/t/mcp.json');
  });

  it('disables built-in tools, hooks, commands and persistence', () => {
    assert.equal(after('--tools'), '');
    assert.ok(args.includes('--strict-mcp-config'));
    assert.equal(after('--permission-mode'), 'dontAsk');
    assert.equal(after('--permission-prompts'), 'none');
    assert.ok(args.includes('--disable-slash-commands'));
    assert.ok(args.includes('--no-session-persistence'));
    assert.equal(after('--setting-sources'), 'user');
    assert.deepEqual(JSON.parse(after('--settings')), { disableAllHooks: true });
    assert.equal(after('--allowedTools'), `${TOOL_PREFIX}*`);
  });

  it('never uses --bare, which would refuse the owner CLI login', () => {
    assert.ok(!args.includes('--bare'));
  });

  it('points the MCP config at the loopback bridge with a bearer token', () => {
    assert.deepEqual(buildMcpConfig({ url: 'http://127.0.0.1:5555/mcp', token: 'abc' }), {
      mcpServers: {
        studysnap: {
          type: 'http',
          url: 'http://127.0.0.1:5555/mcp',
          headers: { Authorization: 'Bearer abc' },
          timeout: 1_800_000,
          alwaysLoad: true
        }
      }
    });
    assert.equal(TOOL_PREFIX, 'mcp__studysnap__');
  });
});

describe('claude child environment', () => {
  it('passes only the allowlist and never server secrets', () => {
    const env = buildChildEnv({
      PATH: '/x',
      HOME: '/home/node',
      DATABASE_URL: 'pg',
      JWT_ACCESS_SECRET: 's',
      AI_KEY_ENCRYPTION_KEY: 'k',
      S3_SECRET_KEY: 's3',
      CLAUDE_CODE_OAUTH_TOKEN: 't',
      CLAUDE_CONFIG_DIR: '/home/node/.claude'
    });
    assert.equal(env.PATH, '/x');
    assert.equal(env.CLAUDE_CONFIG_DIR, '/home/node/.claude');
    assert.equal(env.HOME, '/home/node');
    assert.equal(env.CLAUDE_CODE_OAUTH_TOKEN, 't');
    assert.equal(env.CLAUDE_CODE_DISABLE_CLAUDE_MDS, '1');
    for (const secret of ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'AI_KEY_ENCRYPTION_KEY', 'S3_SECRET_KEY']) {
      assert.equal(env[secret], undefined, secret);
    }
  });

  it('reports which credential the CLI will use', () => {
    assert.equal(authSourceOf({ ANTHROPIC_API_KEY: 'k' }), 'api-key');
    assert.equal(authSourceOf({ CLAUDE_CODE_OAUTH_TOKEN: 't' }), 'oauth-token');
    assert.equal(authSourceOf({ ANTHROPIC_API_KEY: '' }), 'cli-login');
  });
});
