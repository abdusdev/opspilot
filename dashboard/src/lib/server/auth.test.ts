import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as handleGet, POST as handlePost } from '@/app/api/[...path]/route';
import { GET as callback } from '@/app/auth/google/callback/route';
import { GET as start } from '@/app/auth/google/route';
import { POST as logout } from '@/app/auth/logout/route';
import { proxy } from '@/proxy';
import { safeReturnTo } from '../return-to';
import { readAuthConfig } from './auth-config';
import { currentUser, signAttempt, signSession, SESSION_COOKIE } from './session';

const ENV = {
  GOOGLE_CLIENT_ID: 'test-client',
  GOOGLE_CLIENT_SECRET: 'test-client-secret',
  DASHBOARD_ALLOWED_EMAILS: 'Sam@Example.test, alex@example.test',
  DASHBOARD_SESSION_SECRET: 'only-for-these-tests-0123456789abcdef',
};
const SAM = { email: 'sam@example.test', name: 'Sam' };
const HOME = 'http://localhost:3001';

const config = () => readAuthConfig(ENV)!;
const sessionCookie = async (user = SAM) => `${SESSION_COOKIE}=${await signSession(config(), user)}`;
const withCookie = (url: string, cookie: string, init: RequestInit = {}) =>
  new Request(url, { ...init, headers: { cookie, ...init.headers } });
const params = (...path: string[]) => ({ params: Promise.resolve({ path }) });

beforeEach(() => {
  for (const [name, value] of Object.entries(ENV)) vi.stubEnv(name, value);
  vi.stubEnv('DASHBOARD_DATA', 'sample');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('sign-in settings', () => {
  it('are complete only with credentials, a long secret and someone allowed', () => {
    expect(config().allowedEmails).toEqual(new Set(['sam@example.test', 'alex@example.test']));
    expect(config().redirectUrl).toBe(`${HOME}/auth/google/callback`);
    for (const name of Object.keys(ENV)) {
      expect(readAuthConfig({ ...ENV, [name]: 'replace-me' })).toBeNull();
    }
    expect(readAuthConfig({ ...ENV, DASHBOARD_SESSION_SECRET: 'short' })).toBeNull();
  });
});

describe('sessions', () => {
  it('identify an allowed person', async () => {
    expect(await currentUser(withCookie(HOME, await sessionCookie()))).toEqual(SAM);
  });

  it('stop working when the person is removed from the list, or the token is not ours', async () => {
    const cookie = await sessionCookie();
    expect(await currentUser(withCookie(HOME, cookie), { ...ENV, DASHBOARD_ALLOWED_EMAILS: 'alex@example.test' })).toBeNull();
    expect(await currentUser(withCookie(HOME, `${cookie}x`))).toBeNull();
    const attempt = await signAttempt(config(), { state: 's', codeVerifier: 'v', returnTo: '/' });
    expect(await currentUser(withCookie(HOME, `${SESSION_COOKIE}=${attempt}`))).toBeNull();
  });
});

describe('without sign-in', () => {
  it('sends pages to the sign-in page, remembering where the person was going', async () => {
    const response = await proxy(new NextRequest(`${HOME}/incidents/12`));
    expect(response.headers.get('location')).toBe(`${HOME}/signin?returnTo=%2Fincidents%2F12`);
  });

  it('answers 401 to API calls, in the proxy and again in the route', async () => {
    expect((await proxy(new NextRequest(`${HOME}/api/incidents`))).status).toBe(401);
    expect((await handleGet(new Request(`${HOME}/api/incidents`), params('incidents'))).status).toBe(401);
  });

  it('leaves signing in open', async () => {
    for (const path of ['/signin', '/auth/google', '/auth/google/callback']) {
      const response = await proxy(new NextRequest(`${HOME}${path}`));
      expect(response.headers.get('x-middleware-next')).toBe('1');
    }
  });

  it('lets a signed-in person through', async () => {
    const request = new NextRequest(HOME, { headers: { cookie: await sessionCookie() } });
    expect((await proxy(request)).headers.get('x-middleware-next')).toBe('1');
  });
});

describe('changing something', () => {
  it('is only accepted from the dashboard’s own pages', async () => {
    const cookie = await sessionCookie();
    const post = (origin: string) =>
      handlePost(
        withCookie(`${HOME}/api/incidents/12/approve`, cookie, { method: 'POST', headers: { origin } }),
        params('incidents', '12', 'approve'),
      );
    expect((await post('http://evil.example')).status).toBe(403);
    expect((await post(HOME)).status).not.toBe(403);
    expect(logout(new Request(`${HOME}/auth/logout`, { method: 'POST' })).status).toBe(403);
  });
});

describe('signing in with Google', () => {
  /** Starts, then returns to the callback as Google would. */
  async function signIn(email: string, verified = true) {
    const started = await start(new Request(`${HOME}/auth/google?returnTo=/incidents/12`));
    const google = new URL(started.headers.get('location')!);
    const attempt = started.cookies.get('opspilot_signin')!.value;
    let verifier = '';
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (url.includes('/token')) {
        verifier = (init.body as URLSearchParams).get('code_verifier')!;
        return Response.json({ access_token: 'access' });
      }
      return Response.json({ email, email_verified: verified, name: 'Sam' });
    });
    const back = `${HOME}/auth/google/callback?code=abc&state=${google.searchParams.get('state')}`;
    const finished = await callback(withCookie(back, `opspilot_signin=${attempt}`));
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(google.searchParams.get('code_challenge'));
    return finished;
  }

  it('gives an allowed person a session and returns them to their page', async () => {
    const response = await signIn('SAM@example.test');
    expect(response.headers.get('location')).toBe(`${HOME}/incidents/12`);
    const cookie = `${SESSION_COOKIE}=${response.cookies.get(SESSION_COOKIE)!.value}`;
    expect(await currentUser(withCookie(HOME, cookie))).toEqual(SAM);
  });

  it('refuses someone who is not on the list', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const response = await signIn('stranger@example.test');
    expect(response.headers.get('location')).toContain('error=not_allowed');
    expect(response.cookies.get(SESSION_COOKIE)).toBeUndefined();
  });

  it('refuses an email Google has not verified', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await signIn('sam@example.test', false)).headers.get('location')).toContain('error=failed');
  });

  it('refuses a callback that was not started here', async () => {
    const response = await callback(new Request(`${HOME}/auth/google/callback?code=abc&state=guessed`));
    expect(response.headers.get('location')).toContain('error=expired');
  });

  it('only returns to pages of the dashboard', () => {
    for (const value of ['https://evil.example', '//evil.example', '/\\evil.example', undefined]) {
      expect(safeReturnTo(value)).toBe('/');
    }
  });
});
