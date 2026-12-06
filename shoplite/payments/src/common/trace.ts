import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/** Holds the trace ID of the request being handled, so every log line can include it. */
export const traceStore = new AsyncLocalStorage<{ traceId: string }>();

export function newTraceId(): string {
  return randomBytes(16).toString('hex');
}

export function currentTraceId(): string {
  return traceStore.getStore()?.traceId ?? '';
}

export function traceMiddleware(_req: Request, _res: Response, next: NextFunction): void {
  traceStore.run({ traceId: newTraceId() }, () => next());
}
