import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './app.module';
import { REDIS } from './redis/redis.module';

describe('payments', () => {
  async function start(ping: () => Promise<unknown>) {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(REDIS)
      .useValue({ ping, disconnect: () => undefined })
      .compile();
    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    return app;
  }

  it('is healthy when Redis answers', async () => {
    const app = await start(async () => 'PONG');
    await request(app.getHttpServer()).get('/health').expect(200, { status: 'ok', checks: { redis: 'up' } });
    await app.close();
  });

  it('reports a Redis it cannot reach', async () => {
    const app = await start(async () => {
      throw new Error('connect ECONNREFUSED');
    });
    const response = await request(app.getHttpServer()).get('/health').expect(503);
    expect(response.body).toEqual({ status: 'error', checks: { redis: 'down' } });
    await app.close();
  });
});
