import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';
import { isSpanContextValid, trace } from '@opentelemetry/api';
import type { NextFunction, Request, Response } from 'express';

/** Holds the trace ID of the request being handled, so every log line can include it. */
export const traceStore = new AsyncLocalStorage<{ traceId: string }>();

/** W3C Trace Context: version-traceid-parentid-flags. */
const TRACEPARENT = /^[0-9a-f]{2}-([0-9a-f]{32})-[0-9a-f]{16}-[0-9a-f]{2}$/;

export function newTraceId(): string {
  return randomBytes(16).toString('hex');
}

/** The trace ID of the OpenTelemetry span in progress. Undefined when tracing is off. */
function spanTraceId(): string | undefined {
  const context = trace.getActiveSpan()?.spanContext();
  return context && isSpanContextValid(context) ? context.traceId : undefined;
}

/** Logs and traces share one ID, so a log line leads to its trace. */
export function currentTraceId(): string {
  return spanTraceId() ?? traceStore.getStore()?.traceId ?? '';
}

export function traceIdFrom(header: string | string[] | undefined): string | undefined {
  const match = typeof header === 'string' ? TRACEPARENT.exec(header.trim()) : null;
  return match && !/^0+$/.test(match[1]) ? match[1] : undefined;
}

/** The header that hands the current trace ID to the next service. */
export function traceparent(): string | undefined {
  // With tracing on, OpenTelemetry adds the header itself; a second one would break it.
  if (spanTraceId()) return undefined;
  const traceId = currentTraceId();
  return traceId ? `00-${traceId}-${randomBytes(8).toString('hex')}-01` : undefined;
}

/** Keeps the caller's trace ID, or creates one when the request has none. */
export function traceMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const traceId = spanTraceId() ?? traceIdFrom(req.headers.traceparent) ?? newTraceId();
  traceStore.run({ traceId }, () => next());
}
