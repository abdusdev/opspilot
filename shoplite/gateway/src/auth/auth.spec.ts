import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { DB_POOL } from '../database/database.module';
import { readAuthConfig } from './auth.config';
import { GoogleClient } from './google.client';
import { safeReturnTo } from './return-to';

const USER = { id: 7, email: 'sam@example.com', name: 'Sam', avatarUrl: null };
const PROFILE = { sub: 'google-123', email: USER.email, name: USER.name, picture: null };

describe('Google sign-in', () => {
  const saved: unknown[][] = [];
  let app: INestApplication;
  let fetchProfile: jest.SpyInstance;

  beforeAll(async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client';
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
    process.env.SESSION_SECRET = 'a-long-secret-used-only-by-these-tests';
    const pool = {
      query: async (_sql: string, values: unknown[]) => {
        saved.push(values);
        return { rows: [USER] };
      },
      end: async () => undefined,
    };
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DB_POOL)
      .useValue(pool)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    fetchProfile = jest.spyOn(app.get(GoogleClient), 'fetchProfile').mockResolvedValue(PROFILE);
  });

  afterAll(async () => {
    await app.close();
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.SESSION_SECRET;
  });

  /** Goes to Google and comes back, as a browser would. */
  async function signIn(agent: ReturnType<typeof request.agent>, returnTo = '/orders') {
    const start = await agent.get('/auth/google').query({ returnTo }).expect(302);
    const google = new URL(start.headers.location);
    return agent.get('/auth/google/callback').query({ code: 'abc', state: google.searchParams.get('state') });
  }

  it('sends the browser to Google with a state and a PKCE challenge', async () => {
    const response = await request(app.getHttpServer()).get('/auth/google').expect(302);
    const url = new URL(response.headers.location);
    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('client_id')).toBe('test-client');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')).toBeTruthy();
    expect(response.headers.location).not.toContain('test-client-secret');
    expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/);
  });

  it('saves the user, starts a session and returns to the wanted page', async () => {
    const agent = request.agent(app.getHttpServer());
    const callback = await signIn(agent, '/orders');

    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe('/orders');
    expect(saved[0]).toEqual(['google-123', 'sam@example.com', 'Sam', null]);
    const session = ([] as string[]).concat(callback.headers['set-cookie']).find((c) => c.startsWith('shoplite_session='));
    expect(session).toMatch(/HttpOnly/);
    expect(session).toMatch(/SameSite=Lax/);

    await agent.get('/auth/me').expect(200, { user: USER });
    await agent.post('/auth/logout').expect(204);
    await agent.get('/auth/me').expect(200, { user: null });
  });

  it('refuses a callback that does not match this browser', async () => {
    fetchProfile.mockClear();
    const response = await request(app.getHttpServer())
      .get('/auth/google/callback')
      .query({ code: 'abc', state: 'made-up' })
      .expect(302);
    expect(response.headers.location).toBe('/signin?error=expired&returnTo=%2F');
    expect(fetchProfile).not.toHaveBeenCalled();
  });

  it('returns to the sign-in page when Google rejects the code', async () => {
    fetchProfile.mockRejectedValueOnce(new Error('Google answered 400 to /token'));
    const callback = await signIn(request.agent(app.getHttpServer()));
    expect(callback.headers.location).toBe('/signin?error=failed&returnTo=%2Forders');
  });

  it('treats a forged session cookie as signed out', async () => {
    const forged = 'shoplite_session=eyJhbGciOiJub25lIn0.eyJzdWIiOiI3In0.';
    await request(app.getHttpServer()).get('/auth/me').set('Cookie', forged).expect(200, { user: null });
  });
});

describe('sign-in settings', () => {
  it('stays off without real credentials', () => {
    expect(readAuthConfig({ GOOGLE_CLIENT_ID: 'replace-me', GOOGLE_CLIENT_SECRET: '' }).google).toBeNull();
  });

  it('marks cookies secure when the shop is served over HTTPS', () => {
    expect(readAuthConfig({ GOOGLE_REDIRECT_URL: 'https://shop.example/api/auth/google/callback' }).secureCookies).toBe(true);
    expect(readAuthConfig({}).secureCookies).toBe(false);
  });

  it('only returns to pages on this site', () => {
    expect(safeReturnTo('/orders/3?paid=1')).toBe('/orders/3?paid=1');
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', '/a b', '', 5, undefined]) {
      expect(safeReturnTo(bad)).toBe('/');
    }
  });
});
