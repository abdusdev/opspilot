import type { Pool } from 'pg';

/** What to log when requests are queuing for a connection, or nothing when they are not. */
export function poolPressure(pool: Pool, max: number): string | undefined {
  const waiting = pool.waitingCount;
  if (waiting === 0) return undefined;
  const inUse = pool.totalCount - pool.idleCount;
  return `Database pool exhausted: ${waiting} requests waiting, ${inUse} of ${max} connections in use`;
}
