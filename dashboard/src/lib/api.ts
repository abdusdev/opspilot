/**
 * Every call the dashboard makes to the OpsPilot API, as listed in contracts/api_endpoints.md.
 * The browser calls this app's /api, which passes the call on (OPSPILOT_API_URL sets where to).
 */
import { parseDetail, parseRecord } from './parse';
import type { IncidentDetail, IncidentRecord } from './types';

export class ApiError extends Error {
  /** The HTTP status, or 0 when no response arrived. */
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function messageFrom(body: unknown, status: number): string {
  const message = (body as { message?: unknown } | null)?.message;
  if (typeof message === 'string' && message) return message;
  if (Array.isArray(message) && message.length > 0) return message.join('. ');
  return `Something went wrong (status ${status}). Try again.`;
}

async function call(path: string, init: RequestInit = {}): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { ...init, headers: { accept: 'application/json', ...init.headers } });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError('The dashboard could not be reached. Check your connection and try again.', 0);
  }
  const body: unknown = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(messageFrom(body, response.status), response.status);
  return body;
}

const unexpected = () => new ApiError('The API sent an answer the dashboard does not understand.', 502);

function post(path: string, body?: object): Promise<unknown> {
  return call(path, {
    method: 'POST',
    ...(body && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
}

/** `GET /api/incidents`, newest first. */
export async function listIncidents(signal?: AbortSignal): Promise<IncidentRecord[]> {
  const body = await call('/incidents', { signal });
  if (!Array.isArray(body)) throw unexpected();
  return body.map((item) => parseRecord(item) ?? fail());
}

function fail(): never {
  throw unexpected();
}

/** `GET /api/incidents/:id` */
export async function getIncident(id: number, signal?: AbortSignal): Promise<IncidentDetail> {
  return parseDetail(await call(`/incidents/${id}`, { signal })) ?? fail();
}

/** `GET /api/incidents/:id/stream`, the address for an EventSource. */
export function incidentStreamUrl(id: number): string {
  return `/api/incidents/${id}/stream`;
}

/** `POST /api/ask`. Answers with the ID of the new investigation. */
export async function ask(question: string): Promise<number> {
  const body = (await post('/ask', { question })) as { incident_id?: unknown } | null;
  return typeof body?.incident_id === 'number' ? body.incident_id : fail();
}

/** `POST /api/incidents/:id/approve` */
export async function approveFix(id: number): Promise<void> {
  await post(`/incidents/${id}/approve`);
}

/** `POST /api/incidents/:id/reject`. A reason is required. */
export async function rejectFix(id: number, reason: string): Promise<void> {
  await post(`/incidents/${id}/reject`, { reason });
}
