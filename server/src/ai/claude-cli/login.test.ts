import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ClaudeLoginService, type ClaudeLoginOptions } from './login';
import { fakeAuthCli, type FakeAuthState } from './testing/fake-cli';

function service(initial: FakeAuthState, overrides: Partial<ClaudeLoginOptions> = {}) {
  const fake = fakeAuthCli(initial);
  const login = new ClaudeLoginService({
    bin: fake.bin,
    binArgs: fake.binArgs,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, CLAUDE_CODE_OAUTH_TOKEN: 'env-token', ANTHROPIC_API_KEY: 'env-key' },
    urlTimeoutMs: 3000,
    codeTimeoutMs: 3000,
    ...overrides
  });
  return { login, fake };
}

const code = (error: unknown) => (error as { getResponse(): { code: string } }).getResponse().code;

describe('ClaudeLoginService', () => {
  it('reads the auth status JSON, logged in or not', async () => {
    assert.deepEqual(await service({ loggedIn: false }).login.authStatus(), { loggedIn: false });
    const status = await service({ loggedIn: true }).login.authStatus();
    assert.equal(status?.loggedIn, true);
    assert.equal(status?.email, 'owner@example.com');
    assert.equal(status?.subscriptionType, 'pro');
  });

  it('returns null status when the CLI cannot run', async () => {
    const { login } = service({ loggedIn: false }, { bin: '/nonexistent/claude', binArgs: [] });
    assert.equal(await login.authStatus(), null);
  });

  it('starts a login, exposes the OAuth URL and completes with a good code', async () => {
    const { login, fake } = service({ loggedIn: false });
    const started = await login.start();
    assert.equal(started.url, 'https://claude.com/cai/oauth/authorize?code=true&client_id=fake&state=xyz');
    assert.ok(started.loginId);
    assert.ok(Date.parse(started.expiresAt) > Date.now());
    const state = fake.state();
    assert.equal(state.sawToken, false, 'env tokens must not reach the login child');
    assert.equal(state.browser, '/bin/true');
    const status = await login.submitCode(started.loginId, '  good  ');
    assert.equal(status.loggedIn, true);
    assert.equal(fake.state().loggedIn, true);
    assert.equal(login.current(), null);
  });

  it('reuses the login in progress instead of starting a second one', async () => {
    const { login } = service({ loggedIn: false });
    const first = await login.start();
    const second = await login.start();
    assert.equal(second.loginId, first.loginId);
    login.cancel(first.loginId);
    assert.equal(login.current(), null);
  });

  it('fails a wrong code and clears the login', async () => {
    const { login } = service({ loggedIn: false });
    const started = await login.start();
    await assert.rejects(login.submitCode(started.loginId, 'bad'), (error) => code(error) === 'CLAUDE_LOGIN_FAILED');
    assert.equal(login.current(), null);
  });

  it('fails when the CLI re-prompts instead of exiting', async () => {
    const { login } = service({ loggedIn: false, mode: 'reprompt' }, { codeTimeoutMs: 500 });
    const started = await login.start();
    await assert.rejects(login.submitCode(started.loginId, 'good'), (error) => code(error) === 'CLAUDE_LOGIN_FAILED');
    assert.equal(login.current(), null);
  });

  it('rejects malformed codes without touching the CLI', async () => {
    const { login } = service({ loggedIn: false });
    const started = await login.start();
    for (const bad of ['', 'two words', 'a\nb', 'x'.repeat(513)]) {
      await assert.rejects(login.submitCode(started.loginId, bad), (error) => code(error) === 'CLAUDE_LOGIN_CODE_INVALID');
    }
    assert.equal(login.current()?.loginId, started.loginId);
    login.cancel(started.loginId);
  });

  it('rejects an unknown login id', async () => {
    const { login } = service({ loggedIn: false });
    await assert.rejects(login.submitCode('nope', 'good'), (error) => code(error) === 'CLAUDE_LOGIN_NOT_FOUND');
  });

  it('fails the start when no URL appears in time', async () => {
    const { login } = service({ loggedIn: false, mode: 'no-url' }, { urlTimeoutMs: 300 });
    await assert.rejects(login.start(), (error) => code(error) === 'CLAUDE_LOGIN_FAILED');
    assert.equal(login.current(), null);
  });

  it('expires a login left open past its TTL', async () => {
    const { login } = service({ loggedIn: false }, { ttlMs: 200 });
    const started = await login.start();
    await new Promise((resolve) => setTimeout(resolve, 400));
    assert.equal(login.current(), null);
    await assert.rejects(login.submitCode(started.loginId, 'good'), (error) => code(error) === 'CLAUDE_LOGIN_NOT_FOUND');
  });

  it('logs out', async () => {
    const { login, fake } = service({ loggedIn: true });
    await login.logout();
    assert.equal(fake.state().loggedIn, false);
  });
});
