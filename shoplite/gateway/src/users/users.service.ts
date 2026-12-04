import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../database/database.module';

export interface User {
  id: number;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
}

const COLUMNS = 'id, email, name, avatar_url AS "avatarUrl"';

@Injectable()
export class UsersService {
  private readonly logger = new Logger('Users');

  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  /** Creates the account on the first sign-in and keeps its details up to date after that. */
  async saveFromGoogle(profile: GoogleProfile): Promise<User> {
    const [user] = await this.query(
      `INSERT INTO users (google_sub, email, name, avatar_url)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (google_sub) DO UPDATE
         SET email = EXCLUDED.email, name = EXCLUDED.name, avatar_url = EXCLUDED.avatar_url
       RETURNING ${COLUMNS}`,
      [profile.sub, profile.email, profile.name, profile.picture],
    );
    return user;
  }

  async findById(id: number): Promise<User | null> {
    const [user] = await this.query(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]);
    return user ?? null;
  }

  private async query(sql: string, values: unknown[]): Promise<User[]> {
    try {
      return (await this.pool.query<User>(sql, values)).rows;
    } catch (error) {
      this.logger.error(`User query failed: ${(error as Error).message}`);
      throw new ServiceUnavailableException('Accounts are unavailable right now. Try again.');
    }
  }
}
