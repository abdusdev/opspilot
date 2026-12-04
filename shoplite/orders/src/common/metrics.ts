import { Controller, Get, Res } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { collectDefaultMetrics, Histogram, Registry } from 'prom-client';

/** Everything this service reports on GET /metrics. One service runs per process. */
export const metrics = new Registry();
collectDefaultMetrics({ register: metrics });

/** Request latency. Its `_count` by status also gives the request and error rates. */
const httpDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'Time taken to answer HTTP requests',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [metrics],
});

export function httpMetrics(req: Request, res: Response, next: NextFunction): void {
  const stop = httpDuration.startTimer();
  // 'close' also fires when the caller gives up before the answer is sent.
  res.on('close', () => {
    // The route pattern, such as /orders/:id, so each order does not become its own series.
    const matched: unknown = req.route?.path;
    const route = typeof matched === 'string' && !matched.includes('*') ? matched : 'unmatched';
    if (route === '/metrics') return;
    stop({ method: req.method, route, status: res.writableFinished ? res.statusCode : 499 });
  });
  next();
}

@Controller('metrics')
export class MetricsController {
  @Get()
  async scrape(@Res() res: Response): Promise<void> {
    res.set('content-type', metrics.contentType).send(await metrics.metrics());
  }
}
