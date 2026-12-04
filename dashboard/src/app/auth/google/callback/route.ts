import { NextResponse } from 'next/server';
import { safeReturnTo } from '@/lib/return-to';
import { baseUrl, readAuthConfig } from '@/lib/server/auth-config';
import { fetchGoogleUser } from '@/lib/server/google';
import {
  ATTEMPT_COOKIE,
  readAttempt,
  readCookie,
  SESSION_COOKIE,
  SESSION_SECONDS,
  signSession,
} from '@/lib/server/session';

export const dynamic = 'force-dynamic';

type Problem = 'not_configured' | 'cancelled' | 'expired' | 'not_allowed' | 'failed';

/** Google sends the browser back here. */
export async function GET(request: Request): Promise<NextResponse> {
  const query = new URL(request.url).searchParams;
  const config = readAuthConfig();
  const attempt = config ? await readAttempt(config, readCookie(request, ATTEMPT_COOKIE)) : null;
  const returnTo = safeReturnTo(attempt?.returnTo);

  const finish = (response: NextResponse) => {
    // An attempt works once.
    response.cookies.set(ATTEMPT_COOKIE, '', { path: '/auth', maxAge: 0 });
    return response;
  };
  const backToSignIn = (error: Problem) =>
    finish(NextResponse.redirect(`${baseUrl()}/signin?${new URLSearchParams({ error, returnTo })}`));

  if (!config) return backToSignIn('not_configured');
  if (query.has('error')) return backToSignIn('cancelled');
  const code = query.get('code');
  if (!attempt || !code || query.get('state') !== attempt.state) return backToSignIn('expired');

  let user;
  try {
    user = await fetchGoogleUser(config, code, attempt.codeVerifier);
  } catch (error) {
    console.error(`Google sign-in failed: ${(error as Error).message}`);
    return backToSignIn('failed');
  }
  if (!config.allowedEmails.has(user.email)) {
    console.warn('Sign-in refused: that account is not in DASHBOARD_ALLOWED_EMAILS');
    return backToSignIn('not_allowed');
  }

  const response = NextResponse.redirect(`${config.baseUrl}${returnTo}`);
  response.cookies.set(SESSION_COOKIE, await signSession(config, user), {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.secureCookies,
    path: '/',
    maxAge: SESSION_SECONDS,
  });
  return finish(response);
}
