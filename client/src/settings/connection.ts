export function normalizeApiUrl(value: string): string {
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new Error('Nhập URL đầy đủ, ví dụ https://api.example.com/v1.'); }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.search || url.hash) {
    throw new Error('URL phải dùng HTTP/HTTPS, không chứa mật khẩu, query hoặc fragment.');
  }
  return url.toString().replace(/\/+$/, '');
}

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * The app may use plain HTTP only on the local network (ATS NSAllowsLocalNetworking): IP addresses, one-word
 * names and .local. A full domain name over HTTP, such as a Tailscale name, is blocked by iOS before it is sent.
 */
export function httpBlockedHint(baseUrl: string): string | null {
  let url: URL;
  try { url = new URL(baseUrl); } catch { return null; }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (url.protocol !== 'http:' || IPV4.test(host) || host.includes(':') || !host.includes('.') || host.endsWith('.local')) return null;
  return 'iOS chặn HTTP tới tên miền đầy đủ. Dùng https:// (với Tailscale: chạy scripts/tailscale-https.sh trên máy server) hoặc dùng địa chỉ IP.';
}

export interface ConnectionCheck {
  name: string;
  url: string;
  ok: boolean;
  latencyMs: number;
  message: string;
  checkedAt: string;
}

export async function checkConnection(baseUrl: string, fetcher: typeof fetch = fetch, timeoutMs = 5000): Promise<ConnectionCheck[]> {
  const base = normalizeApiUrl(baseUrl);
  return Promise.all([
    { name: 'API', path: '/health/live', status: 'ok' },
    { name: 'Database (qua API)', path: '/health/ready', status: 'ready' }
  ].map(async (check) => {
    const url = `${base}${check.path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const start = Date.now();
    try {
      const response = await fetcher(url, { signal: controller.signal, headers: { Accept: 'application/json' }, redirect: 'error' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = await response.json();
      if (body?.data?.status !== check.status || (check.status === 'ready' && body?.data?.checks?.database !== 'up')) {
        throw new Error('Phản hồi không đúng health API StudySnap.');
      }
      return { name: check.name, url, ok: true, latencyMs: Date.now() - start, message: 'Đã kết nối', checkedAt: new Date().toISOString() };
    } catch (error) {
      const message = controller.signal.aborted ? 'Hết thời gian chờ' : error instanceof Error ? error.message : 'Không kết nối được';
      const hint = httpBlockedHint(base);
      return { name: check.name, url, ok: false, latencyMs: Date.now() - start, message: hint ? `${message}. ${hint}` : message, checkedAt: new Date().toISOString() };
    } finally { clearTimeout(timer); }
  }));
}
