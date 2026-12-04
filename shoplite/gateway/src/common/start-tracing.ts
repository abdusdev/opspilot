import { ExpressInstrumentation, ExpressLayerType } from '@opentelemetry/instrumentation-express';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { NestInstrumentation } from '@opentelemetry/instrumentation-nestjs-core';
import { UndiciInstrumentation } from '@opentelemetry/instrumentation-undici';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import type { Instrumentation } from '@opentelemetry/instrumentation';
import { NodeSDK } from '@opentelemetry/sdk-node';

/**
 * Sends traces to the collector named by OTEL_EXPORTER_OTLP_ENDPOINT, for example
 * http://otel-collector:4318. Without that setting, tracing is off.
 */
export function startTracing(serviceName: string, instrumentations: Instrumentation[] = []): boolean {
  if (!process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim()) return false;
  // Only traces: metrics come from GET /metrics and logs from standard output.
  process.env.OTEL_METRICS_EXPORTER ??= 'none';
  process.env.OTEL_LOGS_EXPORTER ??= 'none';

  const sdk = new NodeSDK({
    serviceName: process.env.OTEL_SERVICE_NAME || serviceName,
    traceExporter: new OTLPTraceExporter(),
    instrumentations: [
      // Health checks and metric scrapes would bury the real requests.
      new HttpInstrumentation({
        ignoreIncomingRequestHook: (request) => /^\/(health|metrics)\b/.test(request.url ?? ''),
      }),
      new ExpressInstrumentation({ ignoreLayersType: [ExpressLayerType.MIDDLEWARE] }),
      new NestInstrumentation(),
      // Calls between services use fetch.
      new UndiciInstrumentation(),
      ...instrumentations,
    ],
  });
  sdk.start();
  // Send what is still waiting before the container stops.
  process.once('SIGTERM', () => void sdk.shutdown().catch(() => undefined));
  return true;
}
