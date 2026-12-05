import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { authorizeStatus, escapeHtml, evaluateOverall, renderStatusPage, type StatusSnapshot } from './status-page';
import { firstLine, parseHeartbeat, probeTools, readHeartbeats, startHeartbeat, HEARTBEAT_PREFIX } from './worker-heartbeat';

const token = 'a'.repeat(24);

describe('authorizeStatus', () => {
  it('leaves the page open outside production when no token is set', () => {
    assert.equal(authorizeStatus('development', undefined, undefined), 'allow');
  });
  it('hides the page in production when no token is configured', () => {
    assert.equal(authorizeStatus('production', undefined, 'anything'), 'hidden');
  });
  it('requires the exact token whenever one is configured', () => {
    assert.equal(authorizeStatus('development', token, undefined), 'unauthorized');
    assert.equal(authorizeStatus('production', token, 'b'.repeat(24)), 'unauthorized');
    assert.equal(authorizeStatus('production', token, 'short'), 'unauthorized');
    assert.equal(authorizeStatus('production', token, token), 'allow');
  });
});

describe('evaluateOverall', () => {
  const up = [{ name: 'database', ok: true, latencyMs: 1 }, { name: 'redis', ok: true, latencyMs: 1 }];
  const healthyWorker = { tools: [{ ok: true }] };
  it('is ok only with every dependency up and a worker whose tools all work', () => {
    assert.equal(evaluateOverall(up, [healthyWorker]), 'ok');
  });
  it('is down when the database is unreachable', () => {
    assert.equal(evaluateOverall([{ name: 'database', ok: false, latencyMs: 2000 }], [healthyWorker]), 'down');
  });
  it('is degraded when redis fails, no worker is alive, or a deck tool is missing', () => {
    assert.equal(evaluateOverall([up[0]!, { name: 'redis', ok: false, latencyMs: 1 }], [healthyWorker]), 'degraded');
    assert.equal(evaluateOverall(up, []), 'degraded');
    assert.equal(evaluateOverall(up, [{ tools: [{ ok: true }, { ok: false }] }]), 'degraded');
  });
});

describe('renderStatusPage', () => {
  it('escapes every dynamic value', () => {
    assert.equal(escapeHtml(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
    const snapshot: StatusSnapshot = {
      generatedAt: '2026-10-31T00:00:00.000Z',
      overall: 'degraded',
      app: { version: '0.1.0', nodeEnv: 'production', uptimeSeconds: 90, apiPrefix: 'v1', mediaEndpoint: null, limits: {} },
      checks: [{ name: 'storage', ok: false, latencyMs: 3, error: '<script>alert(1)</script>' }],
      migrations: null,
      queue: null,
      workers: [{
        id: 'h:1', hostname: '<img src=x>', pid: 1, startedAt: 's', updatedAt: 'u', concurrency: 1, ageSeconds: 3,
        tools: [{ name: 'libreoffice', bin: 'soffice', ok: false, error: 'not installed' }]
      }],
      data: null
    };
    const html = renderStatusPage(snapshot);
    assert.ok(!html.includes('<script>alert'));
    assert.ok(!html.includes('<img src=x>'));
    assert.ok(html.includes('&lt;script&gt;'));
    assert.ok(html.includes('not installed'));
  });
});

describe('worker heartbeat', () => {
  it('keeps the first non-empty output line', () => {
    assert.equal(firstLine('', '\n pdfinfo version 22.12.0\nCopyright'), 'pdfinfo version 22.12.0');
    assert.equal(firstLine('', ''), undefined);
  });

  it('reports a missing binary instead of throwing', async () => {
    const [probe] = await probeTools([{ name: 'missing', bin: 'studysnap-definitely-missing-bin', args: ['-v'] }]);
    assert.deepEqual(probe, { name: 'missing', bin: 'studysnap-definitely-missing-bin', ok: false, error: 'not installed' });
  });

  it('ignores malformed heartbeat payloads', () => {
    assert.equal(parseHeartbeat(null), null);
    assert.equal(parseHeartbeat('{nope'), null);
    assert.equal(parseHeartbeat('{"id":"x"}'), null);
    assert.equal(parseHeartbeat('{"id":"x","updatedAt":"t","tools":[]}')?.id, 'x');
  });

  it('publishes with a TTL, reads back across scan pages and removes on stop', async () => {
    const store = new Map<string, string>();
    const redis = {
      set: async (key: string, value: string, mode: string, ttl: number) => {
        assert.equal(mode, 'EX');
        assert.ok(ttl > 0);
        store.set(key, value);
        return 'OK' as const;
      },
      del: async (key: string) => Number(store.delete(key)),
      scan: async (cursor: string) => {
        const keys = [...store.keys()];
        return cursor === '0' ? ['1', keys.slice(0, 1)] : ['0', keys.slice(1)];
      },
      mget: async (...keys: string[]) => keys.map((key) => store.get(key) ?? null)
    };
    const heartbeat = (id: string, hostname: string) => () => ({
      id, hostname, pid: 1, startedAt: 's', updatedAt: new Date().toISOString(), concurrency: 1, tools: []
    });
    const stopB = startHeartbeat(redis as any, heartbeat('b', 'beta'), 60_000);
    const stopA = startHeartbeat(redis as any, heartbeat('a', 'alpha'), 60_000);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual([...store.keys()].sort(), [`${HEARTBEAT_PREFIX}a`, `${HEARTBEAT_PREFIX}b`]);
    assert.deepEqual((await readHeartbeats(redis as any)).map((worker) => worker.hostname), ['alpha', 'beta']);
    await stopA();
    await stopB();
    assert.equal(store.size, 0);
  });
});
