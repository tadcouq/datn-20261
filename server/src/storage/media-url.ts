import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Short-lived links to stored images (slide pages and thumbnails), served by the API itself at
 * `/media?k&e&s`, so an image works wherever the API does: LAN IP, Tailscale, or an HTTPS domain.
 * k = base64url object key, e = expiry (unix seconds), s = HMAC-SHA256 of `k.e`.
 */
const encode = (value: string) => Buffer.from(value).toString('base64url');

function sign(k: string, e: string, secret: string): string {
  // Domain-separated from the JWT use of the same secret.
  return createHmac('sha256', `studysnap-media-v1:${secret}`).update(`${k}.${e}`).digest('base64url');
}

/** Query string (without `?`) for `key`, valid for `ttlSeconds`. */
export function mediaQuery(key: string, ttlSeconds: number, secret: string, now = Date.now()): string {
  const k = encode(key);
  const e = String(Math.floor(now / 1000) + ttlSeconds);
  return new URLSearchParams({ k, e, s: sign(k, e, secret) }).toString();
}

/** The object key when the link is genuine and not expired, else null. */
export function verifyMedia(query: Record<string, unknown>, secret: string, now = Date.now()): string | null {
  const { k, e, s } = query;
  if (typeof k !== 'string' || typeof e !== 'string' || typeof s !== 'string' || !/^\d{1,12}$/.test(e)) return null;
  if (Number(e) * 1000 < now) return null;
  const expected = Buffer.from(sign(k, e, secret));
  const given = Buffer.from(s);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return Buffer.from(k, 'base64url').toString();
}
