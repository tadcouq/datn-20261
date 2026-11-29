import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Readable } from 'node:stream';
import { MediaController } from './media.controller';
import { mediaQuery, verifyMedia } from './media-url';
import { requestBase, withRequestBase } from '../common/request-base';

const SECRET = 'x'.repeat(40);
const NOW = Date.parse('2026-11-29T08:00:00Z');

describe('media tokens', () => {
  it('round-trips a key until it expires', () => {
    const query = mediaQuery('users/u/decks/d/slides/1-thumb.webp', 300, SECRET, NOW);
    const params = Object.fromEntries(new URLSearchParams(query));
    assert.equal(verifyMedia(params, SECRET, NOW + 299_000), 'users/u/decks/d/slides/1-thumb.webp');
    assert.equal(verifyMedia(params, SECRET, NOW + 301_000), null);
  });

  it('refuses a changed key, expiry or signature, and another secret', () => {
    const params = Object.fromEntries(new URLSearchParams(mediaQuery('users/u/a.webp', 300, SECRET, NOW)));
    const other = Object.fromEntries(new URLSearchParams(mediaQuery('users/v/b.webp', 300, SECRET, NOW)));
    assert.equal(verifyMedia({ ...params, k: other.k }, SECRET, NOW), null);
    assert.equal(verifyMedia({ ...params, e: String(Number(params.e) + 1000) }, SECRET, NOW), null);
    assert.equal(verifyMedia({ ...params, s: 'A'.repeat(43) }, SECRET, NOW), null);
    assert.equal(verifyMedia(params, 'y'.repeat(40), NOW), null);
    assert.equal(verifyMedia({}, SECRET, NOW), null);
  });
});

describe('request base', () => {
  it('is the origin and prefix the caller used, only inside the request', () => {
    assert.equal(requestBase(), undefined);
    withRequestBase('https://macbook.tail056eab.ts.net/v1', () => {
      assert.equal(requestBase(), 'https://macbook.tail056eab.ts.net/v1');
    });
  });
});

describe('MediaController', () => {
  function harness(object: { body: Readable; contentType?: string } | null) {
    const sent: Record<string, unknown> = { headers: {} };
    const response: any = {
      setHeader: (name: string, value: string) => { (sent.headers as any)[name] = value; },
      status: (code: number) => { sent.status = code; return response; }
    };
    const storage: any = { stream: async () => { if (!object) throw Object.assign(new Error('missing'), { name: 'NoSuchKey' }); return object; } };
    const controller = new MediaController(storage, { get: (name: string) => name === 'SIGNED_URL_TTL_SECONDS' ? 300 : SECRET } as any);
    return { controller, response, sent };
  }

  it('streams a signed object with its type and a private cache header', async () => {
    const { controller, response, sent } = harness({ body: Readable.from([Buffer.from('img')]), contentType: 'image/webp' });
    const params = Object.fromEntries(new URLSearchParams(mediaQuery('users/u/a.webp', 300, SECRET, Date.now())));
    const piped: Buffer[] = [];
    response.write = (chunk: Buffer) => { piped.push(chunk); return true; };
    response.end = () => undefined;
    response.on = () => response; response.once = () => response; response.emit = () => true;
    await controller.get(params, response);
    assert.equal((sent.headers as any)['Content-Type'], 'image/webp');
    assert.match((sent.headers as any)['Cache-Control'], /^private, max-age=\d+$/);
  });

  it('answers 403 to a bad token and 404 to a missing object', async () => {
    await assert.rejects(harness(null).controller.get({ k: 'a', e: '1', s: 'b' }, {} as any),
      (error: any) => error.getStatus() === 403 && error.getResponse().code === 'MEDIA_LINK_INVALID');
    const params = Object.fromEntries(new URLSearchParams(mediaQuery('users/u/gone.webp', 300, SECRET, Date.now())));
    await assert.rejects(harness(null).controller.get(params, {} as any),
      (error: any) => error.getStatus() === 404 && error.getResponse().code === 'MEDIA_NOT_FOUND');
  });
});
