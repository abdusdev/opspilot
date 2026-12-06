import type { NextFunction, Request, Response } from 'express';
import type { JsonLogger } from './json-logger';
import { traceStore } from './trace';

/** Health checks and metric scrapes run every few seconds, so only their failures are logged. */
const QUIET_PATHS = new Set(['/health', '/metrics']);

export function requestLogger(logger: JsonLogger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const started = process.hrtime.bigint();
    const store = traceStore.getStore();
    // The path only: query strings can carry secrets such as OAuth codes.
    const path = req.originalUrl.split('?')[0];

    res.on('finish', () => {
      const status = res.statusCode;
      if (QUIET_PATHS.has(path) && status < 500) return;
      const entry = {
        message: `${req.method} ${path} ${status}`,
        method: req.method,
        path,
        status,
        duration_ms: Math.round(Number(process.hrtime.bigint() - started) / 1e5) / 10,
      };
      const write = () => {
        if (status >= 500) logger.error(entry);
        else if (status >= 400) logger.warn(entry);
        else logger.log(entry);
      };
      if (store) traceStore.run(store, write);
      else write();
    });
    next();
  };
}
