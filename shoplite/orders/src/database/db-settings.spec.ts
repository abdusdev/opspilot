import type { Pool } from 'pg';
import { readDbSettings } from './db-settings';
import { poolPressure } from './pool-pressure';

describe('database settings', () => {
  it('has every fault off by default', () => {
    expect(readDbSettings({})).toEqual({ poolMax: 20, workMs: 150, slowQueryMs: 0 });
    expect(readDbSettings({ SLOW_QUERY_ENABLED: 'false', SLOW_QUERY_MS: '900' }).slowQueryMs).toBe(0);
  });

  it('turns the faults on', () => {
    expect(readDbSettings({ DB_POOL_MAX: '2' }).poolMax).toBe(2);
    expect(readDbSettings({ SLOW_QUERY_ENABLED: 'true' }).slowQueryMs).toBe(600);
  });

  it('ignores values that make no sense', () => {
    for (const value of ['', '0', '-3', '2.5', 'many']) expect(readDbSettings({ DB_POOL_MAX: value }).poolMax).toBe(20);
    expect(readDbSettings({ DB_WORK_MS: '0' }).workMs).toBe(0);
  });

  it('reports requests queuing for a connection', () => {
    const pool = (waitingCount: number) => ({ waitingCount, totalCount: 2, idleCount: 0 }) as Pool;
    expect(poolPressure(pool(0), 2)).toBeUndefined();
    expect(poolPressure(pool(7), 2)).toBe('Database pool exhausted: 7 requests waiting, 2 of 2 connections in use');
  });
});
