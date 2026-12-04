import { Controller, Get } from '@nestjs/common';
import { OrdersClient } from '../orders-client/orders.client';

/** The catalogue is public: no sign-in needed to browse. */
@Controller('products')
export class ProductsController {
  constructor(private readonly orders: OrdersClient) {}

  @Get()
  list(): Promise<unknown> {
    return this.orders.json('/products');
  }
}
