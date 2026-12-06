import { apiUrl } from './config';
import type { ApiRoute } from './routes';

const TIMEOUT_MS = 15_000;
/** Far more than a question or a reason needs. */
const MAX_BODY = 10_000;

function address(route: ApiRoute): string {
  if (route.name === 'ask') return '/api/ask';
  if (route.name === 'list') return '/api/incidents';
  return route.name === 'detail' ? `/api/incidents/${route.id}` : `/api/incidents/${route.id}/${route.name}`;
}

/** Passes a call on to the OpsPilot API. */
export async function forward(request: Request, route: ApiRoute): Promise<Response> {
  const stream = route.name === 'stream';
  const headers = new Headers({ accept: stream ? 'text/event-stream' : 'application/json' });
  const lastEvent = request.headers.get('last-event-id');
  if (stream && lastEvent) headers.set('last-event-id', lastEvent);

  let body: string | undefined;
  if (request.method === 'POST') {
    body = await request.text();
    if (body.length > MAX_BODY) return Response.json({ message: 'That is too long.' }, { status: 413 });
    if (body) headers.set('content-type', 'application/json');
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${apiUrl()}${address(route)}`, {
      method: request.method,
      headers,
      body: body || undefined,
      redirect: 'manual',
      cache: 'no-store',
      // A stream stays open until the browser leaves; everything else must answer in time.
      signal: stream ? request.signal : AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return Response.json({ message: 'The OpsPilot API is not reachable. Try again shortly.' }, { status: 502 });
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      'content-type': upstream.headers.get('content-type') ?? 'application/json',
      'cache-control': 'no-store',
    },
  });
}
