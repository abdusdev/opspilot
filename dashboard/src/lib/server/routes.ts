import { parseIncidentId } from '../incident-id';

/** The only calls the browser may make. Anything else, such as /internal, is not reachable through the dashboard. */
export type ApiRoute = { name: 'list' } | { name: 'detail'; id: number };

export function matchRoute(method: string, path: string[]): ApiRoute | null {
  if (method !== 'GET' || path[0] !== 'incidents') return null;
  if (path.length === 1) return { name: 'list' };

  const id = parseIncidentId(path[1]);
  return id && path.length === 2 ? { name: 'detail', id } : null;
}
