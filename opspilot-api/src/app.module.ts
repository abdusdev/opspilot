import { INestApplication, Module, ValidationPipe } from '@nestjs/common';
import { Ai } from './ai';
import { DashboardController, HealthController, InternalController, MetricsController } from './controllers';
import { Database } from './db';
import { IncidentsService } from './incidents.service';

@Module({
  controllers: [HealthController, DashboardController, InternalController, MetricsController],
  providers: [Database, Ai, IncidentsService],
})
export class AppModule {}

/** What main.ts and the tests both need. */
export function configureApp(app: INestApplication): void {
  // Unknown fields are dropped; a missing or wrong one is answered with 400.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
}
