/**
 * The browser only ever talks to this app. Requests under /api are forwarded to the gateway,
 * whose address comes from GATEWAY_URL at run time.
 */

/** Only these gateway areas are reachable from the browser (not /health or /metrics). */
const PUBLIC_PREFIXES = ['auth', 'products', 'checkout', 'orders'];

export function isPublicPath(segments: string[]): boolean {
  if (segments.length === 0 || !PUBLIC_PREFIXES.includes(segments[0])) return false;
  return segments.every((part) => part !== '' && part !== '.' && part !== '..' && !part.includes('/'));
}

export function gatewayUrl(): string {
  return (process.env.GATEWAY_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
}

export const REQUEST_HEADERS = ['accept', 'authorization', 'content-type', 'cookie', 'idempotency-key'];
export const RESPONSE_HEADERS = ['cache-control', 'content-disposition', 'content-type', 'location'];
