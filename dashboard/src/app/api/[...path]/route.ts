import { dataSource } from '@/lib/server/config';
import { forward } from '@/lib/server/forward';
import { matchRoute } from '@/lib/server/routes';
import { sampleApi } from '@/lib/server/sample-api';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ path: string[] }> };

/** The browser only talks to this app. It answers from sample data or passes the call to the OpsPilot API. */
export async function GET(request: Request, context: Context): Promise<Response> {
  const { path } = await context.params;
  const route = matchRoute('GET', path);
  if (!route) return Response.json({ message: 'Not found' }, { status: 404 });

  return dataSource() === 'sample' ? sampleApi(route) : forward(request, path);
}
