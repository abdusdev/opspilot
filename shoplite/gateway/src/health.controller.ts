import { Controller, Get, Inject } from '@nestjs/common';
import type { Pool } from 'pg';
import { runHealthChecks } from './common/health';
import { DB_POOL } from './database/database.module';

@Controller('health')
export class HealthController {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  @Get()
  health() {
    return runHealthChecks({ database: () => this.pool.query('SELECT 1') });
  }
}
