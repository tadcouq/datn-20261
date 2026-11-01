import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { Agent, fetch } from 'undici';
import { LlmError } from './llm.types';
import { isBlockedAddress } from './url-guard';

export interface HttpOptions {
  timeoutMs: number;
  maxBytes: number;
  /** Re-check every resolved address at connect time (OPENAI_COMPATIBLE), defeating DNS rebinding. */
  guardAddresses: boolean;
  /** Strings that must never appear in error messages (the API key). */
  secrets: string[];
}

type LookupCallback = (error: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

function guardedLookup(hostname: string, options: { all?: boolean }, callback: LookupCallback): void {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, '');
    const list = addresses as LookupAddress[];
    if (list.length === 0 || list.some(({ address }) => isBlockedAddress(address))) {
      return callback(Object.assign(new Error('Blocked internal address'), { code: 'EAI_BLOCKED' }), '');
    }
    if (options.all) return callback(null, list);
    callback(null, list[0]!.address, list[0]!.family);
  });
}

const guardedAgent = new Agent({ connect: { lookup: guardedLookup as never } });
const plainAgent = new Agent();

function scrub(text: string, secrets: string[]): string {
  let result = text;
  for (const secret of secrets) if (secret) result = result.split(secret).join('***');
  return result;
}

export function statusError(status: number, detail: string): LlmError {
  const suffix = detail ? `: ${detail}` : '';
  if (status === 401 || status === 403) return new LlmError('AI_PROVIDER_AUTH_FAILED', `API key bị từ chối (${status})${suffix}`);
  if (status === 404) return new LlmError('AI_MODEL_NOT_FOUND', `Không tìm thấy model hoặc endpoint (404)${suffix}`);
  if (status === 429) return new LlmError('AI_PROVIDER_RATE_LIMITED', `Provider đang giới hạn tần suất (429)${suffix}`);
  if (status >= 500) return new LlmError('AI_PROVIDER_UNAVAILABLE', `Provider lỗi (${status})${suffix}`);
  return new LlmError('AI_PROVIDER_BAD_REQUEST', `Provider từ chối yêu cầu (${status})${suffix}`);
}

/** POSTs JSON with a timeout, a response size cap and no redirects; returns the parsed body. */
export async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  options: HttpOptions
): Promise<unknown> {
  let response: Awaited<ReturnType<typeof fetch>>;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', ...headers },
      body: JSON.stringify(body),
      redirect: 'manual',
      signal: AbortSignal.timeout(options.timeoutMs),
      dispatcher: options.guardAddresses ? guardedAgent : plainAgent
    });
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause;
    if (cause?.code === 'EAI_BLOCKED') {
      throw new LlmError('AI_BASE_URL_UNSAFE', 'Base URL trỏ tới địa chỉ nội bộ.');
    }
    const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    throw new LlmError('AI_PROVIDER_UNAVAILABLE', timedOut ? 'Provider phản hồi quá thời gian chờ.' : 'Không kết nối được tới provider.');
  }

  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel();
    throw new LlmError('AI_PROVIDER_BAD_REQUEST', `Provider chuyển hướng (${response.status}); hãy dùng URL cuối cùng.`);
  }

  const chunks: Buffer[] = [];
  let size = 0;
  if (response.body) {
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > options.maxBytes) {
        await response.body.cancel().catch(() => undefined);
        throw new LlmError('AI_PROVIDER_BAD_REQUEST', 'Phản hồi của provider quá lớn.');
      }
      chunks.push(Buffer.from(chunk));
    }
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (!response.ok) {
    let detail = text;
    try {
      const parsed = JSON.parse(text) as { error?: { message?: unknown } | unknown; message?: unknown };
      const error = parsed.error as { message?: unknown } | string | undefined;
      detail = String((typeof error === 'object' && error?.message) || error || parsed.message || text);
    } catch { /* keep raw text */ }
    throw statusError(response.status, scrub(detail.replace(/\s+/g, ' ').slice(0, 200), options.secrets));
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new LlmError('AI_PROVIDER_UNAVAILABLE', 'Provider trả về dữ liệu không phải JSON.');
  }
}
