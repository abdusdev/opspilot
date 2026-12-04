import { Global, Module } from '@nestjs/common';
import { OrdersClient } from './orders.client';

@Global()
@Module({
  providers: [OrdersClient],
  exports: [OrdersClient],
})
export class OrdersClientModule {}
