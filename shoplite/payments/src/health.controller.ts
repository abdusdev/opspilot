import { Controller, Get, Inject } from '@nestjs/common';
import type Redis from 'ioredis';
import { runHealthChecks } from './common/health';
import { REDIS } from './redis/redis.module';

@Controller('health')
export class HealthController {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  @Get()
  health() {
    return runHealthChecks({ redis: () => this.redis.ping() });
  }
}
