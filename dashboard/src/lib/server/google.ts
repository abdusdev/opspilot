import { createHash } from 'node:crypto';
import type { AuthConfig } from './auth-config';
import type { User } from './session';

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

// The OAuth 2.0 authorisation code flow with PKCE, as in ShopLite's gateway.

/** Where to send the browser so the person can choose their Google account. */
export function authorizationUrl(config: AuthConfig, state: string, codeVerifier: string): string {
  const query = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUrl,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: createHash('sha256').update(codeVerifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return `${AUTHORIZE_URL}?${query}`;
}

async function request(url: string, init: RequestInit): Promise<Record<string, unknown>> {
  const response = await fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`Google answered ${response.status} to ${new URL(url).pathname}`);
  return (await response.json()) as Record<string, unknown>;
}

/** Trades the code Google sent back for the person's verified email and name. */
export async function fetchGoogleUser(config: AuthConfig, code: string, codeVerifier: string): Promise<User> {
  const token = await request(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      code,
      code_verifier: codeVerifier,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUrl,
      grant_type: 'authorization_code',
    }),
  });
  if (typeof token.access_token !== 'string') throw new Error('Google returned no access token');

  const info = await request(USERINFO_URL, { headers: { authorization: `Bearer ${token.access_token}` } });
  if (typeof info.email !== 'string' || info.email_verified !== true) {
    throw new Error('The Google account has no verified email');
  }
  const email = info.email.toLowerCase();
  return { email, name: typeof info.name === 'string' && info.name ? info.name : email };
}
