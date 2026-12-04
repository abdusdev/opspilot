import { randomBytes } from 'node:crypto';
import { Controller, Get, HttpCode, Inject, Logger, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { User, UsersService } from '../users/users.service';
import { AUTH_CONFIG, AuthConfig } from './auth.config';
import { GoogleClient } from './google.client';
import { safeReturnTo } from './return-to';
import { SessionService } from './session.service';

type SignInProblem = 'not_configured' | 'cancelled' | 'expired' | 'failed';

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger('Auth');

  constructor(
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    private readonly google: GoogleClient,
    private readonly sessions: SessionService,
    private readonly users: UsersService,
  ) {}

  /** The browser follows this link, so problems lead back to the sign-in page, not to an error. */
  @Get('google')
  start(@Query('returnTo') returnTo: unknown, @Res() res: Response): void {
    const target = safeReturnTo(returnTo);
    if (!this.config.google) return this.backToSignIn(res, 'not_configured', target);

    const state = randomBytes(16).toString('base64url');
    const codeVerifier = randomBytes(32).toString('base64url');
    this.sessions.saveAttempt(res, { state, codeVerifier, returnTo: target });
    res.redirect(this.google.authorizationUrl(state, codeVerifier));
  }

  @Get('google/callback')
  async callback(
    @Query() query: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const attempt = this.sessions.takeAttempt(req, res);
    const returnTo = safeReturnTo(attempt?.returnTo);
    if (!this.config.google) return this.backToSignIn(res, 'not_configured', returnTo);
    if (query.error) return this.backToSignIn(res, 'cancelled', returnTo);
    if (!attempt || query.state !== attempt.state || typeof query.code !== 'string') {
      return this.backToSignIn(res, 'expired', returnTo);
    }

    try {
      const profile = await this.google.fetchProfile(query.code, attempt.codeVerifier);
      const user = await this.users.saveFromGoogle(profile);
      this.sessions.start(res, user.id);
      this.logger.log(`User ${user.id} signed in`);
      res.redirect(returnTo);
    } catch (error) {
      this.logger.error(`Google sign-in failed: ${(error as Error).message}`);
      this.backToSignIn(res, 'failed', returnTo);
    }
  }

  /** Answers { user: null } to someone who is signed out: that is not an error. */
  @Get('me')
  async me(@Req() req: Request): Promise<{ user: User | null }> {
    const userId = this.sessions.userId(req);
    return { user: userId ? await this.users.findById(userId) : null };
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response): void {
    this.sessions.end(res);
  }

  private backToSignIn(res: Response, problem: SignInProblem, returnTo: string): void {
    res.redirect(`/signin?${new URLSearchParams({ error: problem, returnTo })}`);
  }
}
