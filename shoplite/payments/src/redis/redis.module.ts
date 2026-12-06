import { Global, Inject, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import Redis from 'ioredis';

export const REDIS = Symbol('REDIS');

/** How long a Redis command may take before the request gives up. */
export function redisTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const value = Number(env.REDIS_TIMEOUT_MS);
  return Number.isInteger(value) && value > 0 ? value : 3000;
}

export function createRedis(env: NodeJS.ProcessEnv = process.env): Redis {
  const redis = new Redis(env.REDIS_URL ?? 'redis://localhost:16380', {
    // Connect on first use, and fail a command quickly instead of retrying it many times.
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    commandTimeout: redisTimeoutMs(env),
  });
  redis.on('error', (error) => new Logger('Redis').warn(`Redis connection error: ${error.message}`));
  return redis;
}

@Global()
@Module({
  providers: [{ provide: REDIS, useFactory: () => createRedis() }],
  exports: [REDIS],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }
}
