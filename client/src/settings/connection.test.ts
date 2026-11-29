import assert from 'node:assert/strict';
import { it } from 'node:test';
import { checkConnection, httpBlockedHint, normalizeApiUrl } from './connection';

it('accepts Docker IPs, ports, IPv6 and reverse proxy prefixes', () => {
  assert.equal(normalizeApiUrl(' http://192.168.1.10:3000/v1/ '), 'http://192.168.1.10:3000/v1');
  assert.equal(normalizeApiUrl('https://example.com/study/v1///'), 'https://example.com/study/v1');
  assert.equal(normalizeApiUrl('http://[::1]:3000/v1'), 'http://[::1]:3000/v1');
});
it('rejects credentials, non-HTTP URLs, queries and fragments', () => {
  for (const url of ['localhost:3000', 'ftp://host/v1', 'https://user:pass@host', 'https://host?token=x', 'https://host/#x', '']) {
    assert.throws(() => normalizeApiUrl(url));
  }
});
it('checks API and database independently without credentials', async () => {
  const fetcher: typeof fetch = async (url, init) => {
    assert.equal(new Headers(init?.headers).has('Authorization'), false);
    return String(url).endsWith('/live')
      ? Response.json({ data: { status: 'ok' } })
      : Response.json({ error: {} }, { status: 503 });
  };
  const results = await checkConnection('http://docker:3000/v1', fetcher);
  assert.deepEqual(results.map((r) => r.ok), [true, false]);
  assert.equal(results[1]!.message, 'HTTP 503');
});
it('does not consider an arbitrary HTTP 200 a successful StudySnap connection', async () => {
  const results = await checkConnection('http://docker/v1', async () => Response.json({ status: 'ok' }));
  assert.ok(results.every((result) => !result.ok));
});
it('recognizes database readiness', async () => {
  const results = await checkConnection('http://docker/v1', async (url) => Response.json({ data: String(url).endsWith('/live') ? { status: 'ok' } : { status: 'ready', checks: { database: 'up' } } }));
  assert.ok(results.every((result) => result.ok));
});
it('times out unreachable endpoints', async () => {
  const results = await checkConnection('http://docker/v1', (_url, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
  }), 5);
  assert.ok(results.every((result) => !result.ok && result.message === 'Hết thời gian chờ'));
});
it('explains that iOS blocks plain HTTP to a full domain name, such as a Tailscale name', async () => {
  assert.match(httpBlockedHint('http://macbook.tail056eab.ts.net:3000/v1') ?? '', /https/);
  for (const url of ['https://macbook.tail056eab.ts.net/v1', 'http://100.115.64.47:3000/v1', 'http://192.168.1.16:3000/v1',
    'http://macbook:3000/v1', 'http://studysnap.local:3000/v1', 'http://[::1]:3000/v1']) {
    assert.equal(httpBlockedHint(url), null, url);
  }
  const results = await checkConnection('http://macbook.tail056eab.ts.net:3000/v1', async () => { throw new TypeError('Network request failed'); });
  assert.ok(results.every((result) => !result.ok && /https/.test(result.message)));
});
