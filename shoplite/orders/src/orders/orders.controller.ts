import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Post,
  StreamableFile,
} from '@nestjs/common';
import { CreateOrderDto } from './create-order.dto';
import { renderInvoice } from './invoice-pdf';
import type { Order } from './order';
import { OrdersService, PAYMENT_UNAVAILABLE } from './orders.service';
import { IdempotencyKey, OrderId, UserId } from './request-context';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  history(@UserId() userId: number): Promise<Order[]> {
    return this.orders.history(userId);
  }

  @Get(':id')
  findOne(@UserId() userId: number, @OrderId() orderId: number): Promise<Order> {
    return this.orders.findOne(userId, orderId);
  }

  @Get(':id/invoice')
  async invoice(@UserId() userId: number, @OrderId() orderId: number): Promise<StreamableFile> {
    const order = await this.orders.findOne(userId, orderId);
    if (order.status !== 'paid') throw new ConflictException('An invoice is available once an order is paid.');
    return new StreamableFile(await renderInvoice(order), {
      type: 'application/pdf',
      disposition: `attachment; filename="shoplite-invoice-${order.id}.pdf"`,
    });
  }

  /**
   * 201 when the order is paid. Otherwise the order is still saved, and the answer carries it:
   * 402 declined, 502 payment could not be completed, 409 the same order is still being processed.
   */
  @Post()
  async create(
    @UserId() userId: number,
    @IdempotencyKey() idempotencyKey: string,
    @Body() body: CreateOrderDto,
  ): Promise<Order> {
    const order = await this.orders.create(userId, idempotencyKey, body.items);
    if (order.status === 'paid') return order;

    if (order.status === 'pending') {
      throw new HttpException({ message: 'This order is still being processed.', order }, HttpStatus.CONFLICT);
    }
    const status =
      order.failureReason === PAYMENT_UNAVAILABLE ? HttpStatus.BAD_GATEWAY : HttpStatus.PAYMENT_REQUIRED;
    throw new HttpException({ message: order.failureReason, order }, status);
  }
}
