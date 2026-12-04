import { createServer, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { DB_POOL } from '../database/database.module';

describe('GET /orders', () => {
  let app: INestApplication;
  let orders: Server;
  let session: string;
  const received: { url?: string; userId?: string | string[] }[] = [];

  beforeAll(async () => {
    orders = createServer((req, res) => {
      received.push({ url: req.url, userId: req.headers['x-user-id'] });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('[]');
    });
    await new Promise<void>((resolve) => orders.listen(0, '127.0.0.1', resolve));
    process.env.ORDERS_URL = `http://127.0.0.1:${(orders.address() as AddressInfo).port}`;

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DB_POOL)
      .useValue({ end: async () => undefined })
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    const token = app.get(JwtService, { strict: false }).sign({ sub: '5' }, { audience: 'session' });
    session = `shoplite_session=${token}`;
  });

  afterAll(async () => {
    await app.close();
    orders.closeAllConnections();
    orders.close();
    delete process.env.ORDERS_URL;
  });

  beforeEach(() => (received.length = 0));

  it('needs a signed-in user', async () => {
    await request(app.getHttpServer()).get('/orders').expect(401);
    await request(app.getHttpServer()).get('/orders/1').expect(401);
    expect(received).toHaveLength(0);
  });

  it('asks only for the signed-in user, whatever the request claims', async () => {
    await request(app.getHttpServer()).get('/orders').set('Cookie', session).set('x-user-id', '999').expect(200);
    await request(app.getHttpServer()).get('/orders/12').set('Cookie', session).expect(200);
    expect(received).toEqual([
      { url: '/orders', userId: '5' },
      { url: '/orders/12', userId: '5' },
    ]);
  });

  it('does not pass an odd order number on', async () => {
    for (const id of ['abc', '1%2F..%2Fproducts', '0', '1?x=1']) {
      const response = await request(app.getHttpServer()).get(`/orders/${id}`).set('Cookie', session);
      expect([id, response.status, received.length]).toEqual([id, id === '1?x=1' ? 200 : 404, id === '1?x=1' ? 1 : 0]);
    }
    expect(received[0].url).toBe('/orders/1');
  });
});
