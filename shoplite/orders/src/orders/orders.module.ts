import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrdersRepository } from './orders.repository';
import { OrdersService } from './orders.service';
import { PaymentsClient } from './payments.client';

@Module({
  controllers: [OrdersController],
  providers: [OrdersService, OrdersRepository, PaymentsClient],
})
export class OrdersModule {}
