/** Image links the API hands out: `<origin>/<prefix>/media?k&e&s`, or relative `/<prefix>/media?…`. */
const MEDIA = /^(?:https?:\/\/[^/]+)?\/[^?#]*?\/media\?/;

/**
 * Re-roots every API media link in a response on the server address the app is configured with. The
 * server builds the link from how the request reached it, which a proxy in between (tailscale serve,
 * a reverse proxy) can misreport; the app's own address is the one that is known to work.
 */
export function rebaseMediaUrls<T>(value: T, apiBase: string): T {
  if (typeof value === 'string') {
    const match = MEDIA.exec(value);
    return (match ? `${apiBase}/media?${value.slice(match[0].length)}` : value) as T;
  }
  if (Array.isArray(value)) return value.map((item) => rebaseMediaUrls(item, apiBase)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rebaseMediaUrls(item, apiBase)])) as T;
  }
  return value;
}
