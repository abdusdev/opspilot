// Must be first: tracing changes libraries as they are loaded.
import './tracing';
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './common/configure-app';
import { JsonLogger } from './common/json-logger';
import { readRelease } from './release';

async function bootstrap() {
  const logger = new JsonLogger('payments');
  const app = await NestFactory.create(AppModule, { logger });
  configureApp(app, logger);
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 4002);
  await app.listen(port, '0.0.0.0');
  new Logger('Bootstrap').log(`payments ${readRelease().version} listening on port ${port}`);
}

void bootstrap();
