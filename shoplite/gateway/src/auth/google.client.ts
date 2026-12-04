import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { GoogleProfile } from '../users/users.service';
import { AUTH_CONFIG, AuthConfig } from './auth.config';

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

/** The OAuth 2.0 authorisation code flow with PKCE. */
@Injectable()
export class GoogleClient {
  constructor(@Inject(AUTH_CONFIG) private readonly config: AuthConfig) {}

  /** Where to send the browser so the person can choose their Google account. */
  authorizationUrl(state: string, codeVerifier: string): string {
    const { clientId, redirectUrl } = this.credentials();
    const query = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUrl,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: createHash('sha256').update(codeVerifier).digest('base64url'),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });
    return `${AUTHORIZE_URL}?${query}`;
  }

  /** Trades the code Google sent back for the signed-in person's profile. */
  async fetchProfile(code: string, codeVerifier: string): Promise<GoogleProfile> {
    const { clientId, clientSecret, redirectUrl } = this.credentials();
    const token = await this.request(TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams({
        code,
        code_verifier: codeVerifier,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUrl,
        grant_type: 'authorization_code',
      }),
    });
    if (typeof token.access_token !== 'string') throw new Error('Google returned no access token');

    const info = await this.request(USERINFO_URL, {
      headers: { authorization: `Bearer ${token.access_token}` },
    });
    const { sub, email, name, picture } = info;
    if (typeof sub !== 'string' || typeof email !== 'string' || info.email_verified !== true) {
      throw new Error('The Google account has no verified email');
    }
    return {
      sub,
      email,
      name: typeof name === 'string' && name ? name : email,
      picture: typeof picture === 'string' ? picture : null,
    };
  }

  private credentials() {
    if (!this.config.google) throw new Error('Google sign-in is not configured');
    return this.config.google;
  }

  private async request(url: string, init: RequestInit): Promise<Record<string, unknown>> {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`Google answered ${response.status} to ${new URL(url).pathname}`);
    return (await response.json()) as Record<string, unknown>;
  }
}
