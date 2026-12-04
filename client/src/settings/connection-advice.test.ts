import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { connectionAdvice } from './connection-advice';
import type { ConnectionCheck } from './connection';

const check = (name: string, ok: boolean, message = ok ? 'Đã kết nối' : 'Hết thời gian chờ'): ConnectionCheck =>
  ({ name, url: '', ok, latencyMs: 10, message, checkedAt: '' });

describe('connectionAdvice', () => {
  it('confirms a working server', () => {
    assert.deepEqual(connectionAdvice('http://192.168.1.16:3000/v1', [check('API', true), check('Database (qua API)', true)]), { ok: true, advice: 'connected' });
  });

  it('points at Tailscale for a 100.x or ts.net address that cannot be reached', () => {
    const down = [check('API', false), check('Database (qua API)', false)];
    assert.deepEqual(connectionAdvice('http://100.101.2.3:3000/v1', down), { ok: false, advice: 'tailscale' });
    assert.deepEqual(connectionAdvice('https://macbook.tail056eab.ts.net/v1', down), { ok: false, advice: 'tailscale' });
  });

  it('explains that iOS blocks plain HTTP to a full domain name', () => {
    const down = [check('API', false), check('Database (qua API)', false)];
    assert.deepEqual(connectionAdvice('http://macbook.tail056eab.ts.net/v1', down), { ok: false, advice: 'httpBlocked' });
  });

  it('tells the user to wait when the API answers but the database is not ready', () => {
    assert.deepEqual(connectionAdvice('http://192.168.1.16:3000/v1', [check('API', true), check('Database (qua API)', false)]), { ok: false, advice: 'databaseNotReady' });
  });

  it('suggests the same Wi-Fi for a LAN address that cannot be reached', () => {
    assert.deepEqual(connectionAdvice('http://192.168.1.16:3000/v1', [check('API', false), check('Database (qua API)', false)]), { ok: false, advice: 'sameNetwork' });
  });
});
