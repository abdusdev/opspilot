import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../database/database.module';

export interface Product {
  id: number;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  imageUrl: string;
}

const LIST_PRODUCTS = `
  SELECT id::int AS id, slug, name, description,
         price_cents AS "priceCents", image_url AS "imageUrl"
  FROM products
  ORDER BY id
`;

@Injectable()
export class ProductsService {
  private readonly logger = new Logger('Products');

  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async list(): Promise<Product[]> {
    try {
      const { rows } = await this.pool.query<Product>(LIST_PRODUCTS);
      return rows;
    } catch (error) {
      this.logger.error(`Could not read products: ${(error as Error).message}`);
      throw new ServiceUnavailableException('Products are unavailable right now. Try again.');
    }
  }
}
