import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';

// Loopback, private, link-local (cloud metadata 169.254.169.254), CGNAT,
// multicast/reserved and their IPv6 equivalents. Anything here is refused.
const blocked = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]
] as const) blocked.addSubnet(network, prefix, 'ipv4');
for (const [network, prefix] of [
  ['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['2001:db8::', 32], ['64:ff9b::', 96]
] as const) blocked.addSubnet(network, prefix, 'ipv6');

export class UnsafeUrlError extends Error {}

export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return true;
  if (family === 6) {
    // IPv4-mapped (::ffff:10.0.0.1) must be judged as the IPv4 address.
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return blocked.check(mapped[1]!, 'ipv4');
    return blocked.check(address, 'ipv6');
  }
  return blocked.check(address, 'ipv4');
}

/** Syntax checks for a user-supplied OpenAI-compatible base URL. */
export function parseBaseUrl(raw: string, allowPrivate = false): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new UnsafeUrlError('Base URL không hợp lệ.');
  }
  if (url.protocol !== 'https:' && !(allowPrivate && url.protocol === 'http:')) {
    throw new UnsafeUrlError('Base URL phải dùng HTTPS.');
  }
  if (url.username || url.password) throw new UnsafeUrlError('Base URL không được chứa thông tin đăng nhập.');
  if (url.search || url.hash) throw new UnsafeUrlError('Base URL không được chứa query hoặc fragment.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!allowPrivate && (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
      host.endsWith('.internal') || (isIP(host) !== 0 && isBlockedAddress(host)))) {
    throw new UnsafeUrlError('Base URL trỏ tới địa chỉ nội bộ.');
  }
  return url;
}

/** Resolves the host and rejects it when any address is internal. Used before saving a base URL. */
export async function assertPublicHost(url: URL, allowPrivate = false): Promise<void> {
  if (allowPrivate) return;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) !== 0
    ? [{ address: host }]
    : await lookup(host, { all: true, verbatim: true }).catch(() => {
        throw new UnsafeUrlError('Không phân giải được tên miền của Base URL.');
      });
  if (addresses.length === 0 || addresses.some(({ address }) => isBlockedAddress(address))) {
    throw new UnsafeUrlError('Base URL trỏ tới địa chỉ nội bộ.');
  }
}
