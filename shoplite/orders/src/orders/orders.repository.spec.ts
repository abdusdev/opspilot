import { Logger } from '@nestjs/common';
import type { Pool } from 'pg';
import { readDbSettings } from '../database/db-settings';
import { OrdersRepository } from './orders.repository';

/** Records the SQL it is given. */
function recordingPool(delayMs = 0) {
  const statements: string[] = [];
  const client = {
    query: async (sql: string) => {
      statements.push(sql);
      if (sql.includes('sales report')) await new Promise((resolve) => setTimeout(resolve, delayMs));
      return { rows: sql.includes('INSERT INTO orders') ? [{ id: 1 }] : [] };
    },
    release: () => undefined,
  };
  return { statements, pool: { connect: async () => client } as unknown as Pool };
}

const ITEMS = [{ productId: 1, name: 'Mat', unitPriceCents: 1900, quantity: 1 }];

describe('OrdersRepository faults', () => {
  afterEach(() => jest.restoreAllMocks());

  it('runs no slow query by default', async () => {
    const { pool, statements } = recordingPool();
    const repository = new OrdersRepository(pool, readDbSettings({}));
    await repository.insertPending(1, 'key-12345678', ITEMS);
    await repository.findByUser(1, 50);
    expect(statements.filter((sql) => sql.includes('sales report'))).toHaveLength(0);
    expect(statements.some((sql) => sql.includes('checkout work'))).toBe(true);
  });

  it('runs and logs the slow query when switched on', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { pool, statements } = recordingPool(520);
    const repository = new OrdersRepository(pool, readDbSettings({ SLOW_QUERY_ENABLED: 'true' }));
    await repository.insertPending(1, 'key-12345678', ITEMS);
    await repository.findByUser(1, 50);
    expect(statements.filter((sql) => sql.includes('sales report'))).toHaveLength(2);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/^Slow query took \d+ ms: .*sales report/));
  });
});
