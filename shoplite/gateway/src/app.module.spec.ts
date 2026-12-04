import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './app.module';
import { DB_POOL } from './database/database.module';

describe('gateway', () => {
  async function start(query: () => Promise<unknown>) {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DB_POOL)
      .useValue({ query, end: async () => undefined })
      .compile();
    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    return app;
  }

  it('is healthy when the database answers', async () => {
    const app = await start(async () => ({ rows: [] }));
    await request(app.getHttpServer()).get('/health').expect(200, { status: 'ok', checks: { database: 'up' } });
    await app.close();
  });

  it('reports a database it cannot reach', async () => {
    const app = await start(async () => {
      throw new Error('connect ECONNREFUSED');
    });
    const response = await request(app.getHttpServer()).get('/health').expect(503);
    expect(response.body).toEqual({ status: 'error', checks: { database: 'down' } });
    await app.close();
  });
});
