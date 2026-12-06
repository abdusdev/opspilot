import { Global, Inject, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import Redis from 'ioredis';

export const REDIS = Symbol('REDIS');

export function createRedis(env: NodeJS.ProcessEnv = process.env): Redis {
  const redis = new Redis(env.REDIS_URL ?? 'redis://localhost:16380', {
    // Connect on first use, and fail a command quickly instead of retrying it many times.
    lazyConnect: true,
    maxRetriesPerRequest: 1,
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
