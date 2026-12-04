import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { DB_POOL } from '../database/database.module';

describe('GET /products', () => {
  async function start(query: () => Promise<unknown>) {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DB_POOL)
      .useValue({ query, end: async () => undefined })
      .compile();
    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    return app;
  }

  it('returns the products in the database', async () => {
    const product = {
      id: 1,
      slug: 'felt-desk-mat',
      name: 'Felt desk mat',
      description: 'A soft surface.',
      priceCents: 1900,
      imageUrl: '/products/felt-desk-mat.png',
    };
    const app = await start(async () => ({ rows: [product] }));
    await request(app.getHttpServer()).get('/products').expect(200, [product]);
    await app.close();
  });

  it('returns an empty list when there are none', async () => {
    const app = await start(async () => ({ rows: [] }));
    await request(app.getHttpServer()).get('/products').expect(200, []);
    await app.close();
  });

  it('answers 503 with a plain message when the database fails', async () => {
    const app = await start(async () => {
      throw new Error('password authentication failed for user "shop"');
    });
    const response = await request(app.getHttpServer()).get('/products').expect(503);
    expect(response.body.message).toBe('Products are unavailable right now. Try again.');
    expect(JSON.stringify(response.body)).not.toContain('password');
    await app.close();
  });
});
