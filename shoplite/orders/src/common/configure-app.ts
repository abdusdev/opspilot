import type { INestApplication } from '@nestjs/common';
import { ErrorsFilter } from './errors.filter';
import { JsonLogger } from './json-logger';
import { requestLogger } from './request-logger';
import { traceMiddleware } from './trace';

/** Logging and error handling shared by every ShopLite service. */
export function configureApp(app: INestApplication, logger: JsonLogger): void {
  app.useLogger(logger);
  app.use(traceMiddleware);
  app.use(requestLogger(logger));
  app.useGlobalFilters(new ErrorsFilter(logger));
}
