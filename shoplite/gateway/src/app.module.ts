import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health.controller';
import { OrdersClientModule } from './orders-client/orders-client.module';
import { ProductsController } from './products/products.controller';

@Module({
  imports: [DatabaseModule, AuthModule, OrdersClientModule],
  controllers: [HealthController, ProductsController],
})
export class AppModule {}
