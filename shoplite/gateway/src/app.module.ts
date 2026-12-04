import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { OrdersClientModule } from './orders-client/orders-client.module';
import { ProductsController } from './products/products.controller';

@Module({
  imports: [OrdersClientModule],
  controllers: [HealthController, ProductsController],
})
export class AppModule {}
