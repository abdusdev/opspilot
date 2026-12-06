import { createServer, IncomingMessage, Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { DB_POOL } from '../database/database.module';

describe('GET /products', () => {
  let app: INestApplication | undefined;
  let orders: Server | undefined;

  /** Starts the gateway against a stand-in orders service, or against nothing at all. */
  async function start(handler?: (req: IncomingMessage, res: ServerResponse) => void) {
    const server = createServer(handler);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    process.env.ORDERS_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    if (handler) orders = server;
    else await new Promise((resolve) => server.close(resolve));

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DB_POOL)
      .useValue({ end: async () => undefined })
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    return app.getHttpServer();
  }

  afterEach(async () => {
    await app?.close();
    orders?.closeAllConnections();
    orders?.close();
    orders = undefined;
    delete process.env.ORDERS_URL;
  });

  function answer(status: number, body: string) {
    return (req: IncomingMessage, res: ServerResponse) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(req.url === '/products' ? body : '{}');
    };
  }

  it("returns the orders service's product list", async () => {
    const server = await start(answer(200, '[{"id":1,"name":"Felt desk mat"}]'));
    await request(server)
      .get('/products')
      .expect(200, [{ id: 1, name: 'Felt desk mat' }]);
  });

  it('passes on an error from orders', async () => {
    const server = await start(answer(503, '{"message":"Products are unavailable right now. Try again."}'));
    await request(server)
      .get('/products')
      .expect(503, { message: 'Products are unavailable right now. Try again.' });
  });

  it('says so when orders cannot be reached', async () => {
    const server = await start();
    const response = await request(server).get('/products').expect(503);
    expect(response.body.message).toBe('The shop is unavailable right now. Try again.');
  });

  it('answers 502 when orders sends something that is not JSON', async () => {
    const server = await start(answer(200, 'not json'));
    await request(server).get('/products').expect(502);
  });
});
