import { baseUrl } from '@/lib/server/auth-config';
import { dataSource } from '@/lib/server/config';
import { forward } from '@/lib/server/forward';
import { matchRoute } from '@/lib/server/routes';
import { sameOrigin } from '@/lib/server/same-origin';
import { sampleApi } from '@/lib/server/sample-api';
import { currentUser } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ path: string[] }> };

const refuse = (status: number, message: string) => Response.json({ message }, { status });

/** The browser only talks to this app. It answers from sample data or passes the call to the OpsPilot API. */
async function handle(request: Request, context: Context): Promise<Response> {
  // proxy.ts already turns strangers away. This is checked again where the data is.
  const user = await currentUser(request);
  if (!user) return refuse(401, 'Sign in to continue.');

  const method = request.method === 'POST' ? 'POST' : 'GET';
  if (method === 'POST' && !sameOrigin(request)) return refuse(403, `Open the dashboard at ${baseUrl()} to do that.`);

  const { path } = await context.params;
  const route = matchRoute(method, path);
  if (!route) return refuse(404, 'Not found');

  return dataSource() === 'sample' ? sampleApi(request, route, user) : forward(request, route, user);
}

export const GET = handle;
export const POST = handle;
