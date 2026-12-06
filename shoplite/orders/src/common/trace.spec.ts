import { Controller, Get, INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { trace } from '@opentelemetry/api';
import request from 'supertest';
import { callService, ServiceUnreachableError } from './call-service';
import { configureApp } from './configure-app';
import { JsonLogger } from './json-logger';
import { currentTraceId, traceIdFrom, traceparent, traceStore } from './trace';

let paymentsUrl = '';
let ordersUrl = '';

@Controller()
class PaymentsProbe {
  @Get('charge')
  charge() {
    new Logger('Probe').log('charging');
    return {};
  }
}

@Controller()
class OrdersProbe {
  @Get('order')
  async order() {
    new Logger('Probe').log('ordering');
    await callService('payments', `${paymentsUrl}/charge`);
    return {};
  }
}

@Controller()
class GatewayProbe {
  @Get('checkout')
  async checkout() {
    new Logger('Probe').log('checking out');
    await callService('orders', `${ordersUrl}/order`);
    return {};
  }
}

describe('trace ID', () => {
  const apps: INestApplication[] = [];
  const lines: { trace_id: string; message: string; service: string }[] = [];

  async function start(service: string, controller: new () => unknown): Promise<string> {
    const logger = new JsonLogger(service, (line) => lines.push(JSON.parse(line)));
    const moduleRef = await Test.createTestingModule({ controllers: [controller] }).compile();
    const app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, logger);
    await app.listen(0, '127.0.0.1');
    apps.push(app);
    return app.getUrl();
  }

  beforeAll(async () => {
    paymentsUrl = await start('payments', PaymentsProbe);
    ordersUrl = await start('orders', OrdersProbe);
    await start('gateway', GatewayProbe);
  });

  afterAll(async () => {
    await Promise.all(apps.map((app) => app.close()));
  });

  it('is shared by every log line of one request across three services', async () => {
    lines.length = 0;
    await request(apps[2].getHttpServer()).get('/checkout').expect(200);
    const requestLines = lines.filter((line) => /checking|ordering|charging|GET \//.test(line.message));
    expect(requestLines.length).toBeGreaterThanOrEqual(6);
    expect(new Set(requestLines.map((line) => line.trace_id)).size).toBe(1);
  });

  it('is new for each request that arrives without one', async () => {
    lines.length = 0;
    await request(apps[0].getHttpServer()).get('/charge');
    await request(apps[0].getHttpServer()).get('/charge');
    const ids = lines.filter((line) => line.message === 'charging').map((line) => line.trace_id);
    expect(new Set(ids).size).toBe(2);
  });

  it('ignores a malformed or all-zero header', () => {
    expect(traceIdFrom('nonsense')).toBeUndefined();
    expect(traceIdFrom(`00-${'0'.repeat(32)}-${'1'.repeat(16)}-01`)).toBeUndefined();
    expect(traceIdFrom(`00-${'a'.repeat(32)}-${'1'.repeat(16)}-01`)).toBe('a'.repeat(32));
  });

  it('reports a service that cannot be reached', async () => {
    await expect(callService('orders', 'http://127.0.0.1:1/x', { timeoutMs: 500 })).rejects.toBeInstanceOf(
      ServiceUnreachableError,
    );
  });
});

describe('with OpenTelemetry running', () => {
  const span = { traceId: '1234567890abcdef1234567890abcdef', spanId: '1234567890abcdef', traceFlags: 1 };

  it('logs the trace ID of the active span and leaves the header to OpenTelemetry', () => {
    const active = jest.spyOn(trace, 'getActiveSpan').mockReturnValue(trace.wrapSpanContext(span));
    traceStore.run({ traceId: 'a'.repeat(32) }, () => {
      expect(currentTraceId()).toBe(span.traceId);
      expect(traceparent()).toBeUndefined();
    });
    active.mockRestore();
  });
});
