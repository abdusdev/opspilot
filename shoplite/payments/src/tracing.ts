import { IORedisInstrumentation } from '@opentelemetry/instrumentation-ioredis';
import { startTracing } from './common/start-tracing';

// requireParentSpan: commands outside a request, such as health checks, are not traced.
startTracing('payments', [new IORedisInstrumentation({ requireParentSpan: true })]);
