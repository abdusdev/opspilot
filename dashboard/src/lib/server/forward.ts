import { apiUrl } from './config';

const TIMEOUT_MS = 15_000;

/** Passes a call on to the OpsPilot API. Only call it with a route that matchRoute accepted. */
export async function forward(request: Request, path: string[]): Promise<Response> {
  let upstream: Response;
  try {
    upstream = await fetch(`${apiUrl()}/api/${path.join('/')}`, {
      headers: { accept: 'application/json' },
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return Response.json({ message: 'The OpsPilot API is not reachable. Try again shortly.' }, { status: 502 });
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json' },
  });
}
