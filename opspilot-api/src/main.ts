import 'reflect-metadata';
import { Logger, Module, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Ai } from './ai';
import { DashboardController, InternalController, MetricsController } from './controllers';
import { Database } from './db';
import { IncidentsService } from './incidents.service';

@Module({
  controllers: [DashboardController, InternalController, MetricsController],
  providers: [Database, Ai, IncidentsService],
})
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Unknown fields are dropped; a missing or wrong one is answered with 400.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 4100);
  // Only this machine by default, because /internal has no sign-in.
  await app.listen(port, process.env.HOST ?? '127.0.0.1');
  new Logger('Bootstrap').log(`opspilot-api listening on port ${port}`);
}

void bootstrap();
