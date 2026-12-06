import type { Env } from './config';

/** Sign-in settings. See the dashboard README. */
export interface AuthConfig {
  clientId: string;
  clientSecret: string;
  /** The dashboard's own public address, such as http://localhost:3001. */
  baseUrl: string;
  redirectUrl: string;
  /** Lower-cased. Nobody else gets in. */
  allowedEmails: ReadonlySet<string>;
  sessionSecret: Uint8Array;
  secureCookies: boolean;
}

const SECRET_LENGTH = 32;

/** An empty value or the placeholder from .env.example counts as not set. */
function setting(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed !== 'replace-me' ? trimmed : undefined;
}

/** A signing key, or null unless the value is long enough to be one. */
export function signingKey(value: string | undefined): Uint8Array | null {
  const secret = setting(value);
  return secret && secret.length >= SECRET_LENGTH ? new TextEncoder().encode(secret) : null;
}

export function baseUrl(env: Env = process.env): string {
  return new URL(setting(env.DASHBOARD_URL) ?? 'http://localhost:3001').origin;
}

/** null until sign-in is fully set up. Until then nobody gets in. */
export function readAuthConfig(env: Env = process.env): AuthConfig | null {
  const clientId = setting(env.GOOGLE_CLIENT_ID);
  const clientSecret = setting(env.GOOGLE_CLIENT_SECRET);
  const sessionSecret = signingKey(env.DASHBOARD_SESSION_SECRET);
  const allowedEmails = new Set(
    (setting(env.DASHBOARD_ALLOWED_EMAILS) ?? '')
      .split(/[\s,]+/)
      .filter(Boolean)
      .map((email) => email.toLowerCase()),
  );
  if (!clientId || !clientSecret || !sessionSecret || allowedEmails.size === 0) return null;

  const url = baseUrl(env);
  return {
    clientId,
    clientSecret,
    baseUrl: url,
    redirectUrl: `${url}/auth/google/callback`,
    allowedEmails,
    sessionSecret,
    secureCookies: url.startsWith('https://'),
  };
}
