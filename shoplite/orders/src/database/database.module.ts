import { Global, Inject, Logger, Module, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { Pool } from 'pg';
import { DB_SETTINGS, DbSettings, readDbSettings } from './db-settings';
import { watchPool } from './pool-metrics';
import { poolPressure } from './pool-pressure';

export const DB_POOL = Symbol('DB_POOL');

/** How often to look for requests queuing for a connection. */
const PRESSURE_CHECK_MS = 2000;

export function createPool(settings: DbSettings, env: NodeJS.ProcessEnv = process.env): Pool {
  const pool = new Pool({
    connectionString: env.SHOP_DB_URL ?? 'postgresql://shop:shop@localhost:15433/shop',
    max: settings.poolMax,
    connectionTimeoutMillis: 5000,
  });
  // An idle connection dropping must not crash the service.
  pool.on('error', (error) => new Logger('Database').warn(`Idle database connection failed: ${error.message}`));
  watchPool(pool, settings.poolMax);
  return pool;
}

@Global()
@Module({
  providers: [
    { provide: DB_SETTINGS, useFactory: () => readDbSettings() },
    { provide: DB_POOL, inject: [DB_SETTINGS], useFactory: (settings: DbSettings) => createPool(settings) },
  ],
  exports: [DB_POOL, DB_SETTINGS],
})
export class DatabaseModule implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('Database');
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject(DB_POOL) private readonly pool: Pool,
    @Inject(DB_SETTINGS) private readonly settings: DbSettings,
  ) {}

  onModuleInit(): void {
    this.logger.log(`Database pool allows ${this.settings.poolMax} connections`);
    this.timer = setInterval(() => {
      const pressure = poolPressure(this.pool, this.settings.poolMax);
      if (pressure) this.logger.warn(pressure);
    }, PRESSURE_CHECK_MS);
    this.timer.unref();
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.pool.end();
  }
}
