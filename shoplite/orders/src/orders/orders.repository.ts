import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { DB_POOL } from '../database/database.module';
import { DB_SETTINGS, DbSettings } from '../database/db-settings';
import type { Order, OrderItem, OrderStatus } from './order';

export interface PricedProduct {
  id: number;
  name: string;
  priceCents: number;
}

const SELECT_ORDERS = `
  SELECT o.id, o.status, o.total_cents AS "totalCents", o.failure_reason AS "failureReason",
         o.created_at AS "createdAt",
         (SELECT json_agg(json_build_object(
                   'productId', i.product_id, 'name', i.product_name,
                   'unitPriceCents', i.unit_price_cents, 'quantity', i.quantity) ORDER BY i.id)
            FROM order_items i WHERE i.order_id = o.id) AS items
  FROM orders o
`;

/** A query taking this long is logged, so a slow one can be found in the logs. */
const SLOW_LOG_MS = 500;

/** All the SQL for orders. */
@Injectable()
export class OrdersRepository {
  private readonly logger = new Logger('Database');

  constructor(
    @Inject(DB_POOL) private readonly pool: Pool,
    @Inject(DB_SETTINGS) private readonly settings: DbSettings,
  ) {}

  async findProducts(ids: number[]): Promise<PricedProduct[]> {
    const { rows } = await this.query<PricedProduct>(
      'SELECT id, name, price_cents AS "priceCents" FROM products WHERE id = ANY($1::int[])',
      [ids],
    );
    return rows;
  }

  async findByKey(userId: number, idempotencyKey: string): Promise<Order | null> {
    const { rows } = await this.query<Order>(
      `${SELECT_ORDERS} WHERE o.user_id = $1 AND o.idempotency_key = $2`,
      [userId, idempotencyKey],
    );
    return rows[0] ?? null;
  }

  /** This user's orders, newest first. */
  async findByUser(userId: number, limit: number): Promise<Order[]> {
    return this.withClient(async (client) => {
      await this.slowReport(client);
      const { rows } = await this.timed<Order>(
        client,
        `${SELECT_ORDERS} WHERE o.user_id = $1 ORDER BY o.id DESC LIMIT $2`,
        [userId, limit],
      );
      return rows;
    });
  }

  /** Only finds the order if it belongs to this user. */
  async findById(userId: number, orderId: number): Promise<Order | null> {
    const { rows } = await this.query<Order>(`${SELECT_ORDERS} WHERE o.user_id = $1 AND o.id = $2`, [
      userId,
      orderId,
    ]);
    return rows[0] ?? null;
  }

  /**
   * Saves an order and its items together, as pending.
   * Returns null if this user already has an order with the same key.
   */
  async insertPending(userId: number, idempotencyKey: string, items: OrderItem[]): Promise<number | null> {
    const totalCents = items.reduce((total, item) => total + item.unitPriceCents * item.quantity, 0);

    return this.transaction(async (client) => {
      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO orders (user_id, status, total_cents, idempotency_key)
         VALUES ($1, 'pending', $2, $3)
         ON CONFLICT (user_id, idempotency_key) DO NOTHING
         RETURNING id`,
        [userId, totalCents, idempotencyKey],
      );
      if (!rows[0]) return null;

      // The connection stays busy meanwhile, which is what makes a small pool run out.
      if (this.settings.workMs > 0) {
        await this.timed(client, 'SELECT pg_sleep($1) /* checkout work */', [this.settings.workMs / 1000]);
      }
      await this.slowReport(client);

      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, unit_price_cents, quantity)
         SELECT $1, * FROM unnest($2::int[], $3::text[], $4::int[], $5::int[])`,
        [
          rows[0].id,
          items.map((item) => item.productId),
          items.map((item) => item.name),
          items.map((item) => item.unitPriceCents),
          items.map((item) => item.quantity),
        ],
      );
      return rows[0].id;
    });
  }

  async setStatus(orderId: number, status: OrderStatus, failureReason: string | null): Promise<void> {
    await this.query('UPDATE orders SET status = $2, failure_reason = $3, updated_at = now() WHERE id = $1', [
      orderId,
      status,
      failureReason,
    ]);
  }

  /** The deliberately slow query of the "slow query" fault. It does nothing unless switched on. */
  private async slowReport(client: PoolClient): Promise<void> {
    if (this.settings.slowQueryMs === 0) return;
    await this.timed(client, 'SELECT pg_sleep($1), count(*) FROM order_items /* sales report */', [
      this.settings.slowQueryMs / 1000,
    ]);
  }

  /** Times only the query itself, not the wait for a connection, so the two are not confused. */
  private async timed<T extends QueryResultRow>(
    client: PoolClient,
    sql: string,
    values: unknown[],
  ): Promise<QueryResult<T>> {
    const started = Date.now();
    try {
      return await client.query<T>(sql, values);
    } finally {
      const took = Date.now() - started;
      if (took >= SLOW_LOG_MS) {
        this.logger.warn(`Slow query took ${took} ms: ${sql.replace(/\s+/g, ' ').trim().slice(-120)}`);
      }
    }
  }

  private query<T extends QueryResultRow>(sql: string, values: unknown[]): Promise<QueryResult<T>> {
    return this.withClient((client) => this.timed<T>(client, sql, values));
  }

  private async withClient<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      return await work(client);
    } finally {
      client.release();
    }
  }

  private async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      client.release();
      return result;
    } catch (error) {
      // A connection that cannot even roll back is thrown away rather than reused.
      await client.query('ROLLBACK').then(
        () => client.release(),
        () => client.release(true),
      );
      throw error;
    }
  }
}
