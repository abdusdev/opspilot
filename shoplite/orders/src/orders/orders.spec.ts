import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { DB_POOL } from '../database/database.module';
import type { Order, OrderItem, OrderStatus } from './order';
import { OrdersRepository } from './orders.repository';
import { PAYMENT_UNAVAILABLE } from './orders.service';
import { PaymentResult, PaymentsClient } from './payments.client';

const PRODUCTS = [
  { id: 1, name: 'Felt desk mat', priceCents: 1900 },
  { id: 2, name: 'Quiet wireless mouse', priceCents: 2400 },
];

/** Keeps orders in memory, with the same rules as the SQL. */
class MemoryRepository {
  readonly saved = new Map<number, Order & { userId: number; key: string }>();

  async findProducts(ids: number[]) {
    return PRODUCTS.filter((product) => ids.includes(product.id));
  }

  async findByKey(userId: number, key: string) {
    return [...this.saved.values()].find((o) => o.userId === userId && o.key === key) ?? null;
  }

  async findByUser(userId: number, limit: number) {
    return [...this.saved.values()]
      .filter((order) => order.userId === userId)
      .reverse()
      .slice(0, limit);
  }

  async findById(userId: number, id: number) {
    const order = this.saved.get(id);
    return order?.userId === userId ? { ...order } : null;
  }

  async insertPending(userId: number, key: string, items: OrderItem[]) {
    if (await this.findByKey(userId, key)) return null;
    const id = this.saved.size + 1;
    const totalCents = items.reduce((total, item) => total + item.unitPriceCents * item.quantity, 0);
    const createdAt = '2026-01-01T00:00:00.000Z';
    this.saved.set(id, { id, userId, key, items, totalCents, createdAt, status: 'pending', failureReason: null });
    return id;
  }

  async setStatus(id: number, status: OrderStatus, failureReason: string | null) {
    Object.assign(this.saved.get(id)!, { status, failureReason });
  }
}

describe('POST /orders', () => {
  let app: INestApplication;
  let repository: MemoryRepository;
  let charge: jest.Mock<Promise<PaymentResult>, [number, number, string]>;
  const cart = { items: [{ productId: 1, quantity: 2 }, { productId: 2, quantity: 1 }] };

  beforeEach(async () => {
    repository = new MemoryRepository();
    charge = jest.fn<Promise<PaymentResult>, [number, number, string]>().mockResolvedValue({ outcome: 'succeeded' });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DB_POOL)
      .useValue({ end: async () => undefined })
      .overrideProvider(OrdersRepository)
      .useValue(repository)
      .overrideProvider(PaymentsClient)
      .useValue({ charge })
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  afterEach(() => app.close());

  const order = (body: object = cart, key = 'checkout-key-1') =>
    request(app.getHttpServer()).post('/orders').set('x-user-id', '5').set('idempotency-key', key).send(body);

  it('saves the order with prices from the database and charges the total', async () => {
    const { body } = await order().expect(201);
    expect(body.status).toBe('paid');
    expect(body.totalCents).toBe(6200);
    expect(body.items[0]).toEqual({ productId: 1, name: 'Felt desk mat', unitPriceCents: 1900, quantity: 2 });
    expect(charge).toHaveBeenCalledWith(1, 6200, expect.stringMatching(/^[0-9a-f]{64}$/));
    expect(repository.saved.get(1)?.status).toBe('paid');
  });

  it('does not charge again when the same request is repeated', async () => {
    const first = await order().expect(201);
    const second = await order().expect(201);
    expect(second.body.id).toBe(first.body.id);
    expect(charge).toHaveBeenCalledTimes(1);
    expect(repository.saved.size).toBe(1);
  });

  it('records a declined payment and says why', async () => {
    charge.mockResolvedValue({ outcome: 'declined', reason: 'Over the card limit.' });
    const { body } = await order().expect(402);
    expect(body.message).toBe('Over the card limit.');
    expect(body.order.status).toBe('payment_failed');
    expect(repository.saved.get(1)?.failureReason).toBe('Over the card limit.');
    await order().expect(402);
  });

  it('records a payment that could not be completed', async () => {
    charge.mockResolvedValue({ outcome: 'unavailable' });
    const { body } = await order().expect(502);
    expect(body.message).toBe(PAYMENT_UNAVAILABLE);
    expect(repository.saved.get(1)?.status).toBe('payment_failed');
  });

  it.each([
    ['an empty cart', { items: [] }, 'Your cart is empty'],
    ['a quantity of zero', { items: [{ productId: 1, quantity: 0 }] }, 'quantity must be'],
    ['the same product twice', { items: [cart.items[0], cart.items[0]] }, 'only once'],
    ['a price from outside', { items: [{ productId: 1, quantity: 1, priceCents: 1 }] }, 'priceCents should not exist'],
    ['an unknown product', { items: [{ productId: 99, quantity: 1 }] }, 'no longer sold'],
    ['no items at all', {}, 'items must be a list'],
  ])('rejects %s', async (_name, body, message) => {
    const response = await order(body).expect(400);
    expect(JSON.stringify(response.body.message)).toContain(message);
    expect(repository.saved.size).toBe(0);
    expect(charge).not.toHaveBeenCalled();
  });

  const get = (path: string, userId = '5') => request(app.getHttpServer()).get(path).set('x-user-id', userId);

  it("lists the user's orders, newest first", async () => {
    await order(cart, 'history-key-1').expect(201);
    await order(cart, 'history-key-2').expect(201);
    const { body } = await get('/orders').expect(200);
    expect(body.map((o: Order) => o.id)).toEqual([2, 1]);
    await get('/orders', '6').expect(200, []);
  });

  it('shows one order to its owner only', async () => {
    await order().expect(201);
    const { body } = await get('/orders/1').expect(200);
    expect(body.items).toHaveLength(2);
    await get('/orders/1', '6').expect(404);
    await get('/orders/2').expect(404);
    await get('/orders/1e3').expect(404);
    await get('/orders/99999999999').expect(404);
  });

  it('gives the owner of a paid order its invoice as a PDF', async () => {
    await order().expect(201);
    const response = await get('/orders/1/invoice')
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toBe('attachment; filename="shoplite-invoice-1.pdf"');
    expect((response.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    await get('/orders/1/invoice', '6').expect(404);
  });

  it('has no invoice for an order that was not paid', async () => {
    charge.mockResolvedValue({ outcome: 'declined', reason: 'No.' });
    await order().expect(402);
    await get('/orders/1/invoice').expect(409);
  });

  it('needs a user and an idempotency key', async () => {
    await request(app.getHttpServer()).post('/orders').set('idempotency-key', 'checkout-key-1').send(cart).expect(400);
    await request(app.getHttpServer()).post('/orders').set('x-user-id', '5').send(cart).expect(400);
  });
});
