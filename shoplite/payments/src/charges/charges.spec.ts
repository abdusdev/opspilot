import { INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { createRedis, REDIS, redisTimeoutMs } from '../redis/redis.module';
import { readRelease, RELEASE } from '../release';
import { CARD_LIMIT_CENTS } from './charges.service';

/** Behaves like `SET key value EX seconds NX GET`. */
function memoryRedis() {
  const store = new Map<string, string>();
  return {
    store,
    failure: null as Error | null,
    async set(key: string, value: string) {
      if (this.failure) throw this.failure;
      const earlier = store.get(key);
      if (earlier === undefined) store.set(key, value);
      return earlier ?? null;
    },
    disconnect: () => undefined,
  };
}

describe('POST /charges', () => {
  let app: INestApplication;
  let redis: ReturnType<typeof memoryRedis>;
  const valid = { orderId: 1, amountCents: 5900, idempotencyKey: 'order-1-abc' };
  const charge = (body: object) => request(app.getHttpServer()).post('/charges').send(body);

  beforeEach(async () => {
    redis = memoryRedis();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(REDIS)
      .useValue(redis)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it('charges an amount within the limit', async () => {
    const { body } = await charge(valid).expect(201);
    expect(body).toEqual({ chargeId: expect.stringMatching(/^ch_/), orderId: 1, amountCents: 5900, status: 'succeeded' });
  });

  it('declines an amount over the card limit and says why', async () => {
    const { body } = await charge({ ...valid, amountCents: CARD_LIMIT_CENTS + 1 }).expect(201);
    expect(body.status).toBe('declined');
    expect(body.reason).toMatch(/limit/);
  });

  it('never charges the same key twice, even when both requests arrive together', async () => {
    const [first, second] = await Promise.all([charge(valid), charge(valid)]);
    const third = await charge(valid).expect(201);
    expect(second.body).toEqual(first.body);
    expect(third.body.chargeId).toBe(first.body.chargeId);
    expect(redis.store.size).toBe(1);
  });

  it('refuses a key that was used for a different charge', async () => {
    await charge(valid).expect(201);
    await charge({ ...valid, amountCents: 100 }).expect(422);
    await charge({ ...valid, orderId: 2 }).expect(422);
  });

  it('does not charge and logs "Redis timeout" when Redis is too slow', async () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    redis.failure = new Error('Command timed out');
    await charge(valid).expect(503, {
      message: 'Payments are unavailable right now. Try again.',
      error: 'Service Unavailable',
      statusCode: 503,
    });
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^Redis timeout/));
    expect(redis.store.size).toBe(0);
  });

  it('times Redis commands for GET /metrics', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await charge(valid).expect(201);
    redis.failure = new Error('Command timed out');
    await charge({ ...valid, idempotencyKey: 'order-2-abc' }).expect(503);
    const { text } = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(text).toMatch(/redis_command_duration_seconds_count\{command="set",outcome="ok"\} \d+/);
    expect(text).toMatch(/redis_command_duration_seconds_count\{command="set",outcome="error"\} \d+/);
  });

  it.each([
    ['nothing', {}],
    ['a negative amount', { ...valid, amountCents: -1 }],
    ['a fraction of a cent', { ...valid, amountCents: 10.5 }],
    ['an amount as text', { ...valid, amountCents: '5900' }],
    ['no idempotency key', { orderId: 1, amountCents: 5900 }],
    ['an unexpected field', { ...valid, card: '4242' }],
  ])('rejects %s', async (_name, body) => {
    await charge(body).expect(400);
  });
});

describe('the bad release', () => {
  /** Runs 200 charges against a release, with evenly spread "random" numbers. */
  async function failures(version: string): Promise<number> {
    let turn = 0;
    const release = { ...readRelease({ APP_VERSION: version }), random: () => (turn++ % 100) / 100 };
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(REDIS)
      .useValue(memoryRedis())
      .overrideProvider(RELEASE)
      .useValue(release)
      .compile();
    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    let failed = 0;
    for (let orderId = 1; orderId <= 200; orderId += 1) {
      const body = { orderId, amountCents: 100, idempotencyKey: `order-${orderId}-abc` };
      const { status } = await request(app.getHttpServer()).post('/charges').send(body);
      if (status === 500) failed += 1;
    }
    await app.close();
    return failed;
  }

  afterEach(() => jest.restoreAllMocks());

  it('is v2 only, and fails 30% of charges with an error in the log', async () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    expect(await failures('v1')).toBe(0);
    expect(log).not.toHaveBeenCalled();
    expect(await failures('v2')).toBe(60);
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^Charge failed in payments v2: .* order \d+$/));
  });

  it('is off unless the image says v2', () => {
    expect(readRelease({})).toMatchObject({ version: 'v1', failureRate: 0 });
  });
});

describe('Redis timeout setting', () => {
  it('defaults to 3 seconds, below the 5 second delay of the latency fault', () => {
    expect(redisTimeoutMs({})).toBe(3000);
    expect(redisTimeoutMs({ REDIS_TIMEOUT_MS: 'soon' })).toBe(3000);
    const redis = createRedis({ REDIS_TIMEOUT_MS: '500' });
    expect(redis.options.commandTimeout).toBe(500);
    redis.disconnect();
  });
});
