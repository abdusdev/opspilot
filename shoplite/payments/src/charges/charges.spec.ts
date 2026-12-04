import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { REDIS } from '../redis/redis.module';
import { CARD_LIMIT_CENTS } from './charges.service';

describe('POST /charges', () => {
  let app: INestApplication;
  const valid = { orderId: 1, amountCents: 5900, idempotencyKey: 'order-1-abc' };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(REDIS)
      .useValue({ disconnect: () => undefined })
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  afterEach(() => app.close());

  it('charges an amount within the limit', async () => {
    const { body } = await request(app.getHttpServer()).post('/charges').send(valid).expect(201);
    expect(body).toEqual({ chargeId: expect.stringMatching(/^ch_/), orderId: 1, amountCents: 5900, status: 'succeeded' });
  });

  it('declines an amount over the card limit and says why', async () => {
    const { body } = await request(app.getHttpServer())
      .post('/charges')
      .send({ ...valid, amountCents: CARD_LIMIT_CENTS + 1 })
      .expect(201);
    expect(body.status).toBe('declined');
    expect(body.reason).toMatch(/limit/);
  });

  it.each([
    ['nothing', {}],
    ['a negative amount', { ...valid, amountCents: -1 }],
    ['a fraction of a cent', { ...valid, amountCents: 10.5 }],
    ['an amount as text', { ...valid, amountCents: '5900' }],
    ['no idempotency key', { orderId: 1, amountCents: 5900 }],
    ['an unexpected field', { ...valid, card: '4242' }],
  ])('rejects %s', async (_name, body) => {
    await request(app.getHttpServer()).post('/charges').send(body).expect(400);
  });
});
