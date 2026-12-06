import { readAuthConfig } from './auth-config';
import { readSession, SESSION_COOKIE, type User } from './session';

/** The signed-in team member, from a page's cookies. */
export async function sessionUser(cookieStore: {
  get(name: string): { value: string } | undefined;
}): Promise<User | null> {
  const config = readAuthConfig();
  return config ? readSession(config, cookieStore.get(SESSION_COOKIE)?.value) : null;
}
