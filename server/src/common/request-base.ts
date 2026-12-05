import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

const store = new AsyncLocalStorage<string>();

/** Origin plus API prefix the current request came in on (e.g. https://host.ts.net/v1); undefined outside a request. */
export function requestBase(): string | undefined {
  return store.getStore();
}

export function withRequestBase<T>(base: string, action: () => T): T {
  return store.run(base, action);
}

/**
 * Remembers how the caller reached the API, so links the API hands out (images) use the same address:
 * LAN IP, Tailscale name or HTTPS domain. Proto and host honour X-Forwarded-* from trusted proxies.
 */
export function requestBaseMiddleware(prefix: string) {
  return (request: Request, _response: Response, next: NextFunction) => {
    // Express 5: `host` keeps the port and reads X-Forwarded-Host when the proxy is trusted.
    withRequestBase(`${request.protocol}://${request.host ?? 'localhost'}/${prefix}`, next);
  };
}
