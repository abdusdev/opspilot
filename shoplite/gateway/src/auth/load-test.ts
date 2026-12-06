import { createHash, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Request } from 'express';
import { UsersService } from '../users/users.service';

export const LOAD_TEST_TOKEN = Symbol('LOAD_TEST_TOKEN');

const MIN_TOKEN_LENGTH = 16;

/**
 * The token a load test sends, or null while load-test mode is off.
 * Throws, which stops the gateway, rather than start with a token someone could guess.
 */
export function readLoadTestToken(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.LOAD_TEST_ENABLED?.trim().toLowerCase() !== 'true') return null;

  const token = env.LOAD_TEST_TOKEN?.trim() ?? '';
  if (token === 'replace-me' || token.length < MIN_TOKEN_LENGTH) {
    throw new Error(
      `LOAD_TEST_ENABLED is true, so LOAD_TEST_TOKEN must be a random value of at least ${MIN_TOKEN_LENGTH} characters.`,
    );
  }
  new Logger('Auth').warn('Load-test mode is on: the test token signs in as the load-test user.');
  return token;
}

const digest = (value: string) => createHash('sha256').update(value).digest();

/** The one user a load test acts as, because k6 cannot sign in with Google. */
@Injectable()
export class LoadTestUser {
  private id?: Promise<number>;

  constructor(
    @Inject(LOAD_TEST_TOKEN) private readonly token: string | null,
    private readonly users: UsersService,
  ) {}

  /** The load-test user's ID if the request carries the test token, otherwise null. */
  async userId(request: Request): Promise<number | null> {
    const [scheme, sent] = request.headers.authorization?.split(' ') ?? [];
    if (!this.token || scheme !== 'Bearer' || !sent) return null;
    // Comparing digests takes the same time however much of the token is right.
    if (!timingSafeEqual(digest(sent), digest(this.token))) return null;

    this.id ??= this.save();
    return this.id;
  }

  /** Real Google IDs are numbers, so this account can never be someone's. */
  private async save(): Promise<number> {
    try {
      const user = await this.users.saveFromGoogle({
        sub: 'load-test',
        email: 'load-test@shoplite.invalid',
        name: 'Load test',
        picture: null,
      });
      return user.id;
    } catch (error) {
      this.id = undefined;
      throw error;
    }
  }
}
