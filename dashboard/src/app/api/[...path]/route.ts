import { dataSource } from '@/lib/server/config';
import { forward } from '@/lib/server/forward';
import { matchRoute } from '@/lib/server/routes';
import { sampleApi } from '@/lib/server/sample-api';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ path: string[] }> };

/** The browser only talks to this app. It answers from sample data or passes the call to the OpsPilot API. */
async function handle(request: Request, context: Context): Promise<Response> {
  const { path } = await context.params;
  const route = matchRoute(request.method === 'POST' ? 'POST' : 'GET', path);
  if (!route) return Response.json({ message: 'Not found' }, { status: 404 });

  return dataSource() === 'sample' ? sampleApi(route) : forward(request, route);
}

export const GET = handle;
export const POST = handle;
