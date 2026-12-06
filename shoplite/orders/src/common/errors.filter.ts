import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import type { Response } from 'express';
import type { JsonLogger } from './json-logger';

/** Expected errors keep their status and message. Anything else is logged and returned as a plain 500. */
@Catch()
export class ErrorsFilter implements ExceptionFilter {
  constructor(private readonly logger: JsonLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      res.status(exception.getStatus()).json(typeof body === 'string' ? { message: body } : body);
      return;
    }

    // Body parser errors (bad JSON, too large) carry their own 4xx status.
    const status = (exception as { status?: number }).status;
    if (status && status >= 400 && status < 500) {
      res.status(status).json({ message: 'The request body could not be read.' });
      return;
    }

    const error = exception instanceof Error ? exception : new Error(String(exception));
    this.logger.error({ message: `Unhandled error: ${error.message}`, stack: error.stack });
    res.status(500).json({ message: 'Something went wrong.' });
  }
}
