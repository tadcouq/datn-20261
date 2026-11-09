import { fetch as streamingFetch } from 'expo/fetch';
import { getSession } from '../auth/session';
import { createSseParser, type TutorEvent } from '../domain/tutor';
import { getApiBaseUrl } from '../settings/developer';
import { parseError, refreshAccessToken } from './http';

export interface TutorStreamHandlers {
  onEvent(event: TutorEvent): void;
  /** Text Claude is typing right now; replaced by an `assistant_text` event when it finishes. */
  onDelta(text: string): void;
  onConnection?(connected: boolean): void;
}

const MAX_BACKOFF_MS = 10_000;

/**
 * Follows a tutor session's SSE stream (expo/fetch streams the body on iOS). Reconnects with
 * Last-Event-ID after a drop, so nothing is missed or repeated. Returns a function that stops it.
 */
export function followTutorSession(sessionId: string, afterSeq: number, handlers: TutorStreamHandlers): () => void {
  const controller = new AbortController();
  let lastSeq = afterSeq;
  let refreshed = false;

  async function connect(): Promise<void> {
    const [baseUrl, session] = await Promise.all([getApiBaseUrl(), getSession()]);
    const headers: Record<string, string> = { Accept: 'text/event-stream', 'Last-Event-ID': String(lastSeq) };
    if (session) headers.Authorization = `Bearer ${session.accessToken}`;
    const response = await streamingFetch(`${baseUrl}/tutor/sessions/${sessionId}/events`, { headers, signal: controller.signal });
    if (!response.ok) {
      const error = await parseError(response as unknown as Response);
      if (error.status === 401 && session && !refreshed) {
        refreshed = true;
        await refreshAccessToken(session.refreshToken);
        return connect();
      }
      throw error;
    }
    refreshed = false;
    handlers.onConnection?.(true);
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    const parser = createSseParser();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      for (const message of parser.push(decoder.decode(value, { stream: true }))) {
        if (message.event === 'delta') {
          handlers.onDelta((JSON.parse(message.data) as { text: string }).text);
        } else if (message.event === 'tutor') {
          const event = JSON.parse(message.data) as TutorEvent;
          if (event.seq <= lastSeq) continue;
          lastSeq = event.seq;
          handlers.onEvent(event);
        }
      }
    }
  }

  void (async () => {
    let backoff = 1000;
    while (!controller.signal.aborted) {
      try {
        await connect();
        backoff = 1000;
      } catch (error) {
        if (controller.signal.aborted) return;
        // 4xx other than an expired token (session gone, not admin) will not heal by retrying.
        const status = (error as { status?: number }).status;
        if (status && status >= 400 && status < 500 && status !== 401 && status !== 429) { handlers.onConnection?.(false); return; }
      }
      if (controller.signal.aborted) return;
      handlers.onConnection?.(false);
      await new Promise((resolve) => setTimeout(resolve, backoff));
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
    }
  })();

  return () => controller.abort();
}
