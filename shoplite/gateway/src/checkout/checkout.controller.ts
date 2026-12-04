import { randomUUID } from 'node:crypto';
import { Body, Controller, Headers, Post, UseGuards } from '@nestjs/common';
import { SessionGuard, UserId } from '../auth/session.guard';
import { OrdersClient } from '../orders-client/orders.client';

/** Longer than orders waits for payments, so the real outcome reaches the shopper. */
const CHECKOUT_TIMEOUT_MS = 15_000;

@Controller('checkout')
@UseGuards(SessionGuard)
export class CheckoutController {
  constructor(private readonly orders: OrdersClient) {}

  /**
   * Places and pays for an order. `orders` checks the cart and prices it, and its answer is passed on:
   * 201 paid, 400 bad cart, 402 declined, 502 payment could not be completed.
   *
   * Send the same Idempotency-Key when retrying, so one purchase can never become two orders.
   */
  @Post()
  checkout(
    @UserId() userId: number,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() cart: unknown,
  ): Promise<unknown> {
    return this.orders.json('/orders', {
      method: 'POST',
      body: cart ?? {},
      headers: { 'x-user-id': String(userId), 'idempotency-key': idempotencyKey ?? randomUUID() },
      timeoutMs: CHECKOUT_TIMEOUT_MS,
    });
  }
}
