import { Module, ValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { ChargesController } from './charges/charges.controller';
import { ChargesService } from './charges/charges.service';
import { MetricsController } from './common/metrics';
import { HealthController } from './health.controller';
import { RedisModule } from './redis/redis.module';
import { readRelease, RELEASE } from './release';

@Module({
  imports: [RedisModule],
  controllers: [HealthController, MetricsController, ChargesController],
  providers: [
    ChargesService,
    { provide: RELEASE, useFactory: () => readRelease() },
    {
      // Rejects missing, malformed and unexpected fields before a handler sees them.
      provide: APP_PIPE,
      useValue: new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    },
  ],
})
export class AppModule {}
