import { createServer, IncomingHttpHeaders, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { DB_POOL } from '../database/database.module';
import { readLoadTestToken } from './load-test';

const TOKEN = 'only-for-these-tests-0123456789';

describe('load-test mode setting', () => {
  beforeEach(() => jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('is off unless LOAD_TEST_ENABLED is true', () => {
    expect(readLoadTestToken({})).toBeNull();
    expect(readLoadTestToken({ LOAD_TEST_TOKEN: TOKEN })).toBeNull();
    expect(readLoadTestToken({ LOAD_TEST_ENABLED: 'false', LOAD_TEST_TOKEN: TOKEN })).toBeNull();
    expect(readLoadTestToken({ LOAD_TEST_ENABLED: 'true', LOAD_TEST_TOKEN: TOKEN })).toBe(TOKEN);
  });

  it.each([undefined, '', '   ', 'replace-me', 'short'])('refuses to start with the token %j', (token) => {
    expect(() => readLoadTestToken({ LOAD_TEST_ENABLED: 'true', LOAD_TEST_TOKEN: token })).toThrow(/LOAD_TEST_TOKEN/);
  });
});

describe('a request with the load-test token', () => {
  let orders: Server;
  const received: IncomingHttpHeaders[] = [];
  const queries: unknown[][] = [];

  beforeAll(async () => {
    orders = createServer((req, res) => {
      received.push(req.headers);
      req.resume();
      res.writeHead(201, { 'content-type': 'application/json' });
      res.end('{}');
    });
    await new Promise<void>((resolve) => orders.listen(0, '127.0.0.1', resolve));
    process.env.ORDERS_URL = `http://127.0.0.1:${(orders.address() as AddressInfo).port}`;
  });

  afterAll(() => {
    orders.closeAllConnections();
    orders.close();
    delete process.env.ORDERS_URL;
  });

  beforeEach(() => {
    received.length = 0;
    queries.length = 0;
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete process.env.LOAD_TEST_ENABLED;
    delete process.env.LOAD_TEST_TOKEN;
  });

  async function start(enabled: boolean): Promise<INestApplication> {
    process.env.LOAD_TEST_ENABLED = String(enabled);
    process.env.LOAD_TEST_TOKEN = TOKEN;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DB_POOL)
      .useValue({
        query: async (_sql: string, values: unknown[]) => {
          queries.push(values);
          return { rows: [{ id: 77 }] };
        },
        end: async () => undefined,
      })
      .compile();
    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    return app;
  }

  const checkout = (app: INestApplication, authorization: string) =>
    request(app.getHttpServer()).post('/checkout').set('Authorization', authorization).send({ items: [] });

  it('runs as the load-test user, which is saved once', async () => {
    const app = await start(true);
    await checkout(app, `Bearer ${TOKEN}`).expect(201);
    await checkout(app, `Bearer ${TOKEN}`).expect(201);
    expect(received.map((headers) => headers['x-user-id'])).toEqual(['77', '77']);
    expect(queries).toEqual([['load-test', 'load-test@shoplite.invalid', 'Load test', null]]);
    await app.close();
  });

  it('is rejected when the token is wrong', async () => {
    const app = await start(true);
    for (const authorization of ['Bearer wrong', `Basic ${TOKEN}`, `Bearer ${TOKEN}x`, 'Bearer ']) {
      await checkout(app, authorization).expect(401);
    }
    expect(received).toHaveLength(0);
    await app.close();
  });

  it('is rejected when load-test mode is off', async () => {
    const app = await start(false);
    await checkout(app, `Bearer ${TOKEN}`).expect(401);
    expect(queries).toHaveLength(0);
    expect(received).toHaveLength(0);
    await app.close();
  });
});
