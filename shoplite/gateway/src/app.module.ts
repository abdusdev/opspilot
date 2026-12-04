import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { CheckoutController } from './checkout/checkout.controller';
import { DatabaseModule } from './database/database.module';
import { MetricsController } from './common/metrics';
import { HealthController } from './health.controller';
import { OrdersClientModule } from './orders-client/orders-client.module';
import { OrdersController } from './orders/orders.controller';
import { ProductsController } from './products/products.controller';

@Module({
  imports: [DatabaseModule, AuthModule, OrdersClientModule],
  controllers: [HealthController, MetricsController, ProductsController, CheckoutController, OrdersController],
})
export class AppModule {}
