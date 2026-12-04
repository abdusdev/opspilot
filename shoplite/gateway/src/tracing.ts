import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import { startTracing } from './common/start-tracing';

// requireParentSpan: queries outside a request, such as health checks, are not traced.
startTracing('gateway', [new PgInstrumentation({ requireParentSpan: true })]);
