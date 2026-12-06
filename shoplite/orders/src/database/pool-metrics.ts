import type { Pool } from 'pg';
import { Gauge } from 'prom-client';
import { metrics } from '../common/metrics';

let watched: { pool: Pool; max: number } | undefined;

function gauge(name: string, help: string, read: (pool: Pool, max: number) => number): void {
  new Gauge({
    name,
    help,
    registers: [metrics],
    // Read when Prometheus asks, so the numbers are current.
    collect() {
      this.set(watched ? read(watched.pool, watched.max) : 0);
    },
  });
}

gauge('db_pool_in_use', 'Database connections running a query', (pool) => pool.totalCount - pool.idleCount);
gauge('db_pool_max', 'Most database connections the pool will open', (_pool, max) => max);
gauge('db_pool_waiting', 'Requests waiting for a free database connection', (pool) => pool.waitingCount);

export function watchPool(pool: Pool, max: number): void {
  watched = { pool, max };
}
