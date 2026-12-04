import { jwtVerify, SignJWT, type JWTPayload } from 'jose';
import { readAuthConfig, type AuthConfig } from './auth-config';
import type { Env } from './config';

export const SESSION_COOKIE = 'opspilot_session';
export const ATTEMPT_COOKIE = 'opspilot_signin';

export const SESSION_SECONDS = 8 * 60 * 60;
export const ATTEMPT_SECONDS = 10 * 60;
const API_TOKEN_SECONDS = 60;

export interface User {
  email: string;
  name: string;
}

/** What has to be remembered while the person is away at Google. */
export interface SignInAttempt {
  state: string;
  codeVerifier: string;
  returnTo: string;
}

// Each kind of token has its own audience, so one can never be used as another.
function sign(key: Uint8Array, audience: string, seconds: number, payload: JWTPayload): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(`${seconds}s`)
    .sign(key);
}

async function verify(key: Uint8Array, audience: string, token: string | undefined): Promise<JWTPayload | null> {
  if (!token) return null;
  try {
    return (await jwtVerify(token, key, { audience, algorithms: ['HS256'] })).payload;
  } catch {
    return null;
  }
}

export function signSession(config: AuthConfig, user: User): Promise<string> {
  return sign(config.sessionSecret, 'opspilot-dashboard', SESSION_SECONDS, { sub: user.email, name: user.name });
}

/** The allowed list is checked every time, so removing someone shuts them out at once. */
export async function readSession(config: AuthConfig, token: string | undefined): Promise<User | null> {
  const payload = await verify(config.sessionSecret, 'opspilot-dashboard', token);
  if (!payload?.sub || !config.allowedEmails.has(payload.sub)) return null;
  return { email: payload.sub, name: String(payload.name ?? payload.sub) };
}

export function signAttempt(config: AuthConfig, attempt: SignInAttempt): Promise<string> {
  return sign(config.sessionSecret, 'opspilot-signin', ATTEMPT_SECONDS, { ...attempt });
}

export async function readAttempt(config: AuthConfig, token: string | undefined): Promise<SignInAttempt | null> {
  return (await verify(config.sessionSecret, 'opspilot-signin', token)) as SignInAttempt | null;
}

/** Tells the OpsPilot API who is calling. It is signed with a secret only the two of them have. */
export function signApiToken(key: Uint8Array, user: User): Promise<string> {
  return sign(key, 'opspilot-api', API_TOKEN_SECONDS, { sub: user.email, name: user.name });
}

export function readCookie(request: Request, name: string): string | undefined {
  const pairs = request.headers.get('cookie')?.split(';') ?? [];
  return pairs.map((pair) => pair.trim()).find((pair) => pair.startsWith(`${name}=`))?.slice(name.length + 1);
}

/** The signed-in team member behind a request, or null. */
export async function currentUser(request: Request, env: Env = process.env): Promise<User | null> {
  const config = readAuthConfig(env);
  return config ? readSession(config, readCookie(request, SESSION_COOKIE)) : null;
}
