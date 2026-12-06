import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { safeReturnTo } from '@/lib/return-to';
import { baseUrl, readAuthConfig } from '@/lib/server/auth-config';
import { authorizationUrl } from '@/lib/server/google';
import { ATTEMPT_COOKIE, ATTEMPT_SECONDS, signAttempt } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

/** Starts signing in. The browser follows this link, so problems lead back to the sign-in page. */
export async function GET(request: Request): Promise<NextResponse> {
  const returnTo = safeReturnTo(new URL(request.url).searchParams.get('returnTo'));
  const config = readAuthConfig();
  if (!config) {
    const query = new URLSearchParams({ error: 'not_configured', returnTo });
    return NextResponse.redirect(`${baseUrl()}/signin?${query}`);
  }

  const state = randomBytes(16).toString('base64url');
  const codeVerifier = randomBytes(32).toString('base64url');
  const response = NextResponse.redirect(authorizationUrl(config, state, codeVerifier));
  response.cookies.set(ATTEMPT_COOKIE, await signAttempt(config, { state, codeVerifier, returnTo }), {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.secureCookies,
    path: '/auth',
    maxAge: ATTEMPT_SECONDS,
  });
  return response;
}
