import { parseIncidentId } from '../incident-id';

/** The only calls the browser may make. Anything else, such as /internal, is not reachable through the dashboard. */
export type ApiRoute =
  | { name: 'list' }
  | { name: 'ask' }
  | { name: 'detail' | 'stream' | 'approve' | 'reject'; id: number };

const INCIDENT_ACTIONS = { GET: ['stream'], POST: ['approve', 'reject'] } as const;

export function matchRoute(method: 'GET' | 'POST', path: string[]): ApiRoute | null {
  if (method === 'POST' && path.length === 1 && path[0] === 'ask') return { name: 'ask' };
  if (path[0] !== 'incidents') return null;
  if (path.length === 1) return method === 'GET' ? { name: 'list' } : null;

  const id = parseIncidentId(path[1]);
  if (!id) return null;
  if (path.length === 2) return method === 'GET' ? { name: 'detail', id } : null;

  const action = INCIDENT_ACTIONS[method].find((name) => name === path[2]);
  return path.length === 3 && action ? { name: action, id } : null;
}
