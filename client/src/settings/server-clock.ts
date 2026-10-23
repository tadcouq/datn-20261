import { getApiBaseUrl } from './developer';
import { clockOffset } from '../domain/time';
export async function checkServerClock(): Promise<{ offsetMs: number; latencyMs: number; timestamp: string; url: string }> {
  const url = await getApiBaseUrl();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  const sentAt = Date.now();
  try {
    const response = await fetch(`${url}/health/live`, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json();
    const receivedAt = Date.now();
    if (body?.data?.status !== 'ok' || typeof body.data.timestamp !== 'string') throw new Error('Server không trả thời gian hợp lệ.');
    return { offsetMs: clockOffset(body.data.timestamp, sentAt, receivedAt), latencyMs: receivedAt - sentAt, timestamp: body.data.timestamp, url };
  } finally { clearTimeout(timeout); }
}
