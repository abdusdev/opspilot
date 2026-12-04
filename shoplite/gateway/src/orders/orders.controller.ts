import { Controller, Get, NotFoundException, Param, StreamableFile, UseGuards } from '@nestjs/common';
import { SessionGuard, UserId } from '../auth/session.guard';
import { OrdersClient } from '../orders-client/orders.client';

/** A shopper's own orders. `orders` is told who is asking and returns only theirs. */
@Controller('orders')
@UseGuards(SessionGuard)
export class OrdersController {
  constructor(private readonly orders: OrdersClient) {}

  @Get()
  history(@UserId() userId: number): Promise<unknown> {
    return this.orders.json('/orders', { headers: { 'x-user-id': String(userId) } });
  }

  @Get(':id')
  findOne(@UserId() userId: number, @Param('id') id: string): Promise<unknown> {
    return this.orders.json(`/orders/${orderNumber(id)}`, { headers: { 'x-user-id': String(userId) } });
  }

  @Get(':id/invoice')
  async invoice(@UserId() userId: number, @Param('id') id: string): Promise<StreamableFile> {
    const file = await this.orders.file(`/orders/${orderNumber(id)}/invoice`, {
      headers: { 'x-user-id': String(userId) },
    });
    return new StreamableFile(file.content, { type: file.type, disposition: file.disposition });
  }
}

/** Only digits go into the address of the internal call. */
export function orderNumber(id: string): string {
  if (!/^[1-9]\d{0,8}$/.test(id)) throw new NotFoundException('We could not find that order.');
  return id;
}
