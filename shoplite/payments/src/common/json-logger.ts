import type { LoggerService } from '@nestjs/common';
import { currentTraceId } from './trace';

export type Level = 'debug' | 'info' | 'warn' | 'error';
export type Fields = Record<string, unknown>;

const SECRET_KEY = /authorization|cookie|token|secret|password|api[-_]?key/i;

/**
 * Writes one JSON object per line: timestamp, level, service, message, trace_id.
 * Pass an object with a `message` to add fields. Fields that look like secrets are dropped.
 */
export class JsonLogger implements LoggerService {
  constructor(
    private readonly service: string,
    private readonly write: (line: string) => void = (line) => void process.stdout.write(`${line}\n`),
  ) {}

  log(message: unknown, ...rest: unknown[]): void {
    this.emit('info', message, rest);
  }

  warn(message: unknown, ...rest: unknown[]): void {
    this.emit('warn', message, rest);
  }

  error(message: unknown, ...rest: unknown[]): void {
    this.emit('error', message, rest);
  }

  fatal(message: unknown, ...rest: unknown[]): void {
    this.emit('error', message, rest);
  }

  debug(message: unknown, ...rest: unknown[]): void {
    this.emit('debug', message, rest);
  }

  verbose(message: unknown, ...rest: unknown[]): void {
    this.emit('debug', message, rest);
  }

  /** Nest passes the class name last, and an error's stack before it. */
  private emit(level: Level, message: unknown, rest: unknown[]): void {
    const strings = rest.filter((value): value is string => typeof value === 'string');
    const stack = level === 'error' && strings.length > 1 ? strings[0] : undefined;
    const context = strings.length > 0 ? strings[strings.length - 1] : undefined;

    let text: string;
    let fields: Fields = {};
    if (message instanceof Error) {
      text = message.message;
      fields = { stack: message.stack };
    } else if (typeof message === 'object' && message !== null) {
      const { message: inner, ...others } = message as Fields;
      text = String(inner ?? '');
      fields = Object.fromEntries(Object.entries(others).filter(([key]) => !SECRET_KEY.test(key)));
    } else {
      text = String(message);
    }

    this.write(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level,
        service: this.service,
        message: text,
        trace_id: currentTraceId(),
        ...(context ? { context } : {}),
        ...(stack ? { stack } : {}),
        ...fields,
      }),
    );
  }
}
