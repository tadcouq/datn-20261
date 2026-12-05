import type { Request } from 'express';

const CORS_BASE = {
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Request-Id'],
  exposedHeaders: ['X-Request-Id'],
  credentials: false,
  maxAge: 600
};

/**
 * No Origin (native app, curl) and the server's own origin (the /admin console) are always fine;
 * other browser origins need CORS_ORIGINS. A refused origin just gets no CORS headers, never a 500.
 */
export function isAllowedOrigin(origin: string | undefined, allowed: string[], selfOrigin: string): boolean {
  return !origin || origin === selfOrigin || allowed.includes(origin);
}

export function corsDelegate(allowed: string[]) {
  return (request: Request, callback: (error: Error | null, options: Record<string, unknown>) => void) => {
    const selfOrigin = `${request.protocol}://${request.get('host')}`;
    callback(null, { ...CORS_BASE, origin: isAllowedOrigin(request.header('origin'), allowed, selfOrigin) });
  };
}
