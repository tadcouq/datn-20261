import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { corsDelegate, isAllowedOrigin } from './cors';

describe('CORS origin policy', () => {
  it('allows requests without an Origin and the server’s own origin', () => {
    assert.equal(isAllowedOrigin(undefined, [], 'http://localhost:3000'), true);
    assert.equal(isAllowedOrigin('http://localhost:3000', [], 'http://localhost:3000'), true);
  });

  it('allows configured origins and refuses others', () => {
    assert.equal(isAllowedOrigin('https://app.example.com', ['https://app.example.com'], 'https://api.example.com'), true);
    assert.equal(isAllowedOrigin('https://evil.example', ['https://app.example.com'], 'https://api.example.com'), false);
  });

  it('refuses a foreign origin without raising an error (no 500)', () => {
    const request: any = { protocol: 'https', get: () => 'api.example.com', header: () => 'https://evil.example' };
    let result: { error: Error | null; options: Record<string, unknown> } | null = null;
    corsDelegate([])(request, (error, options) => { result = { error, options }; });
    assert.equal(result!.error, null);
    assert.equal(result!.options.origin, false);
  });

  it('accepts the /admin console calling its own API behind the proxy', () => {
    const request: any = { protocol: 'https', get: () => 'api.example.com', header: () => 'https://api.example.com' };
    let origin: unknown;
    corsDelegate([])(request, (_error, options) => { origin = options.origin; });
    assert.equal(origin, true);
  });
});
