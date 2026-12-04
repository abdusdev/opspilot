import { Global, Inject, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import { Pool } from 'pg';
import { watchPool } from './pool-metrics';

export const DB_POOL = Symbol('DB_POOL');

export function createPool(env: NodeJS.ProcessEnv = process.env): Pool {
  const max = 20;
  const pool = new Pool({
    connectionString: env.SHOP_DB_URL ?? 'postgresql://shop:shop@localhost:15433/shop',
    max,
    connectionTimeoutMillis: 5000,
  });
  // An idle connection dropping must not crash the service.
  pool.on('error', (error) => new Logger('Database').warn(`Idle database connection failed: ${error.message}`));
  watchPool(pool, max);
  return pool;
}

@Global()
@Module({
  providers: [{ provide: DB_POOL, useFactory: () => createPool() }],
  exports: [DB_POOL],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
