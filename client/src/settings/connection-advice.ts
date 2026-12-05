import { httpBlockedHint, type ConnectionCheck } from './connection';

export type ConnectionAdvice = 'connected' | 'httpBlocked' | 'tailscale' | 'databaseNotReady' | 'sameNetwork';

// Tailscale hands out addresses in 100.64.0.0/10 and MagicDNS names under .ts.net.
const TAILSCALE_IPV4 = /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}$/;

/** Turns the two health checks into the one thing the learner should do next. */
export function connectionAdvice(baseUrl: string, checks: ConnectionCheck[]): { ok: boolean; advice: ConnectionAdvice } {
  if (checks.length && checks.every((check) => check.ok)) return { ok: true, advice: 'connected' };
  if (httpBlockedHint(baseUrl)) return { ok: false, advice: 'httpBlocked' };
  if (checks[0]?.ok) return { ok: false, advice: 'databaseNotReady' };
  let host = '';
  try { host = new URL(baseUrl).hostname; } catch { /* normalizeApiUrl rejects bad input before this runs */ }
  if (TAILSCALE_IPV4.test(host) || host.endsWith('.ts.net')) return { ok: false, advice: 'tailscale' };
  return { ok: false, advice: 'sameNetwork' };
}
