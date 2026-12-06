import { createServer, IncomingHttpHeaders, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { DB_POOL } from '../database/database.module';

describe('POST /checkout', () => {
  let app: INestApplication;
  let orders: Server;
  let session: string;
  let answer: { status: number; body: object };
  const received: { headers: IncomingHttpHeaders; body: string }[] = [];
  const cart = { items: [{ productId: 1, quantity: 2 }] };

  beforeAll(async () => {
    orders = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        received.push({ headers: req.headers, body });
        res.writeHead(answer.status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(answer.body));
      });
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

  beforeEach(() => {
    received.length = 0;
    answer = { status: 201, body: { id: 9, status: 'paid' } };
  });

  const checkout = () => request(app.getHttpServer()).post('/checkout').set('Cookie', session);

  it('needs a signed-in user', async () => {
    await request(app.getHttpServer()).post('/checkout').send(cart).expect(401);
    expect(received).toHaveLength(0);
  });

  it('sends the cart to orders for the signed-in user', async () => {
    await checkout()
      .set('Idempotency-Key', 'browser-key-123')
      .set('x-user-id', '999')
      .send(cart)
      .expect(201, { id: 9, status: 'paid' });

    expect(JSON.parse(received[0].body)).toEqual(cart);
    expect(received[0].headers['x-user-id']).toBe('5');
    expect(received[0].headers['idempotency-key']).toBe('browser-key-123');
  });

  it('makes up an idempotency key when none is sent', async () => {
    await checkout().send(cart).expect(201);
    expect(received[0].headers['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it.each([
    [400, { message: ['Your cart is empty'] }],
    [402, { message: 'Declined.', order: { id: 9, status: 'payment_failed' } }],
    [502, { message: 'We could not complete the payment.', order: { id: 9, status: 'payment_failed' } }],
  ])("passes on orders' %s answer", async (status, body) => {
    answer = { status, body };
    await checkout().send(cart).expect(status, body);
  });
});
