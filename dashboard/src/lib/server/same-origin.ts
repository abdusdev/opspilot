import { baseUrl } from './auth-config';
import type { Env } from './config';

/** Whether a request was sent by the dashboard's own pages. Checked before anything is changed. */
export function sameOrigin(request: Request, env: Env = process.env): boolean {
  return request.headers.get('origin') === baseUrl(env);
}
