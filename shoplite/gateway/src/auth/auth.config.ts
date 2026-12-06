import { randomBytes } from 'node:crypto';
import { Logger } from '@nestjs/common';

export const AUTH_CONFIG = Symbol('AUTH_CONFIG');

export interface AuthConfig {
  /** null when no Google credentials are set: the shop runs, but nobody can sign in. */
  google: { clientId: string; clientSecret: string; redirectUrl: string } | null;
  sessionSecret: string;
  secureCookies: boolean;
}

/** An empty value or the placeholder from .env.example counts as not set. */
function setting(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed !== 'replace-me' ? trimmed : undefined;
}

export function readAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  const logger = new Logger('Auth');
  const clientId = setting(env.GOOGLE_CLIENT_ID);
  const clientSecret = setting(env.GOOGLE_CLIENT_SECRET);
  const redirectUrl = setting(env.GOOGLE_REDIRECT_URL) ?? 'http://localhost:3000/api/auth/google/callback';

  let sessionSecret = setting(env.SESSION_SECRET);
  if (!sessionSecret) {
    sessionSecret = randomBytes(32).toString('hex');
    logger.warn('SESSION_SECRET is not set. Using a random one, so sign-ins end when the gateway restarts.');
  }
  if (!clientId || !clientSecret) {
    logger.warn('Google sign-in is off: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not set.');
  }

  return {
    google: clientId && clientSecret ? { clientId, clientSecret, redirectUrl } : null,
    sessionSecret,
    secureCookies: redirectUrl.startsWith('https://'),
  };
}
