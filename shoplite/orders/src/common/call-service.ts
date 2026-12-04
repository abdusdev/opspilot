import { traceparent } from './trace';

/** The other service did not answer: it is down, unreachable or too slow. */
export class ServiceUnreachableError extends Error {
  constructor(
    readonly service: string,
    readonly timedOut: boolean,
  ) {
    super(timedOut ? `${service} did not answer in time` : `${service} is unreachable`);
  }
}

export interface CallOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

/**
 * Calls another ShopLite service, passing on the current trace ID.
 * Any HTTP status is returned to the caller; only a missing answer throws.
 */
export async function callService(
  service: string,
  url: string,
  options: CallOptions = {},
): Promise<Response> {
  const headers: Record<string, string> = { ...options.headers };
  const trace = traceparent();
  if (trace) headers.traceparent = trace;
  if (options.body !== undefined) headers['content-type'] = 'application/json';

  try {
    return await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(options.timeoutMs ?? 5000),
    });
  } catch (error) {
    throw new ServiceUnreachableError(service, (error as Error).name === 'TimeoutError');
  }
}
