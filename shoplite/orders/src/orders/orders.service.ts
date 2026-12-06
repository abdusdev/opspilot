import { createHash } from 'node:crypto';
import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { OrderLineDto } from './create-order.dto';
import type { Order, OrderItem } from './order';
import { OrdersRepository } from './orders.repository';
import { PaymentsClient } from './payments.client';

export const PAYMENT_UNAVAILABLE = 'We could not complete the payment. Try again in a moment.';

/** How many orders the history shows. */
const HISTORY_LIMIT = 50;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger('Orders');

  constructor(
    private readonly orders: OrdersRepository,
    private readonly payments: PaymentsClient,
  ) {}

  /**
   * Saves the order as pending, asks payments to charge it, then records the outcome.
   * No database transaction is held open while waiting for the payment.
   */
  async create(userId: number, idempotencyKey: string, lines: OrderLineDto[]): Promise<Order> {
    const orderId = await this.database(async () => {
      if (await this.orders.findByKey(userId, idempotencyKey)) return null;
      return this.orders.insertPending(userId, idempotencyKey, await this.price(lines));
    });

    // A repeated request gets the order it already made, and is not charged again.
    if (orderId === null) return this.database(() => this.existing(userId, idempotencyKey));

    const order = await this.database(() => this.get(userId, orderId));
    // One payment per user and order key, even if the request is somehow processed twice.
    const paymentKey = createHash('sha256').update(`${userId}:${idempotencyKey}`).digest('hex');
    const payment = await this.payments.charge(orderId, order.totalCents, paymentKey);

    const status = payment.outcome === 'succeeded' ? 'paid' : 'payment_failed';
    const failureReason =
      payment.outcome === 'succeeded'
        ? null
        : payment.outcome === 'declined'
          ? payment.reason
          : PAYMENT_UNAVAILABLE;
    await this.database(() => this.orders.setStatus(orderId, status, failureReason));
    this.logger.log(`Order ${orderId} ${status}`);
    return { ...order, status, failureReason };
  }

  history(userId: number): Promise<Order[]> {
    return this.database(() => this.orders.findByUser(userId, HISTORY_LIMIT));
  }

  /** Someone else's order is answered exactly like one that does not exist. */
  async findOne(userId: number, orderId: number): Promise<Order> {
    const order = await this.database(() => this.orders.findById(userId, orderId));
    if (!order) throw new NotFoundException('We could not find that order.');
    return order;
  }

  /** Takes names and prices from the database, never from the request. */
  private async price(lines: OrderLineDto[]): Promise<OrderItem[]> {
    const products = new Map(
      (await this.orders.findProducts(lines.map((line) => line.productId))).map((product) => [product.id, product]),
    );
    return lines.map(({ productId, quantity }) => {
      const product = products.get(productId);
      if (!product) throw new BadRequestException('Something in your cart is no longer sold. Remove it and try again.');
      return { productId, name: product.name, unitPriceCents: product.priceCents, quantity };
    });
  }

  private async get(userId: number, orderId: number): Promise<Order> {
    const order = await this.orders.findById(userId, orderId);
    if (!order) throw new Error(`Order ${orderId} is missing straight after it was saved`);
    return order;
  }

  private async existing(userId: number, idempotencyKey: string): Promise<Order> {
    const order = await this.orders.findByKey(userId, idempotencyKey);
    if (!order) throw new Error('An order with this key was reported but cannot be found');
    return order;
  }

  /** Turns a database failure into a 503 with a plain message. */
  private async database<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(`Order database error: ${(error as Error).message}`);
      throw new ServiceUnavailableException('Orders are unavailable right now. Try again.');
    }
  }
}
