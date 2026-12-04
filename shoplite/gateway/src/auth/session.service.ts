import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { CookieOptions, Request, Response } from 'express';
import { AUTH_CONFIG, AuthConfig } from './auth.config';

export const SESSION_COOKIE = 'shoplite_session';
export const ATTEMPT_COOKIE = 'shoplite_signin';

const SESSION_SECONDS = 7 * 24 * 60 * 60;
const ATTEMPT_SECONDS = 10 * 60;

/** What has to be remembered while the person is away at Google. */
export interface SignInAttempt {
  state: string;
  codeVerifier: string;
  returnTo: string;
}

/**
 * Both cookies hold a signed token. The two have different audiences,
 * so a sign-in attempt can never be used as a session.
 */
@Injectable()
export class SessionService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  start(res: Response, userId: number): void {
    res.cookie(SESSION_COOKIE, this.sign({ sub: String(userId) }, 'session', SESSION_SECONDS), {
      ...this.cookieOptions(),
      maxAge: SESSION_SECONDS * 1000,
    });
  }

  end(res: Response): void {
    res.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  /** The signed-in user's ID, or null. */
  userId(req: Request): number | null {
    const payload = this.verify<{ sub: string }>(req.cookies?.[SESSION_COOKIE], 'session');
    return payload ? Number(payload.sub) : null;
  }

  saveAttempt(res: Response, attempt: SignInAttempt): void {
    res.cookie(ATTEMPT_COOKIE, this.sign({ ...attempt }, 'signin', ATTEMPT_SECONDS), {
      ...this.cookieOptions(),
      maxAge: ATTEMPT_SECONDS * 1000,
    });
  }

  /** Reads the attempt and forgets it, so it cannot be used twice. */
  takeAttempt(req: Request, res: Response): SignInAttempt | null {
    res.clearCookie(ATTEMPT_COOKIE, this.cookieOptions());
    return this.verify<SignInAttempt>(req.cookies?.[ATTEMPT_COOKIE], 'signin');
  }

  private cookieOptions(): CookieOptions {
    return { httpOnly: true, sameSite: 'lax', secure: this.config.secureCookies, path: '/' };
  }

  private sign(payload: object, audience: string, expiresIn: number): string {
    return this.jwt.sign(payload, { audience, expiresIn });
  }

  private verify<T extends object>(token: unknown, audience: string): T | null {
    if (typeof token !== 'string') return null;
    try {
      return this.jwt.verify<T>(token, { audience, algorithms: ['HS256'] });
    } catch {
      return null;
    }
  }
}
