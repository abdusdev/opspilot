import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, approveFix, ask, getIncident, incidentStreamUrl, listIncidents, rejectFix } from './api';

function respond(status: number, body: unknown) {
  const fetched = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>(async () =>
    typeof body === 'string' ? new Response(body, { status }) : Response.json(body, { status }),
  );
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

describe('the API client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('has a call for each endpoint, with the method and body of the contract', async () => {
    const fetched = respond(202, { incident_id: 13 });
    expect(await ask('Why is checkout slow?')).toBe(13);
    await approveFix(12);
    await rejectFix(12, 'Not now');
    expect(fetched.mock.calls.map(([path, init]) => [init?.method, path, init?.body])).toEqual([
      ['POST', '/api/ask', '{"question":"Why is checkout slow?"}'],
      ['POST', '/api/incidents/12/approve', undefined],
      ['POST', '/api/incidents/12/reject', '{"reason":"Not now"}'],
    ]);
    expect(incidentStreamUrl(12)).toBe('/api/incidents/12/stream');
  });

  it('fills in what a response leaves out', async () => {
    respond(200, [{ incident_id: 1, status: 'detected' }]);
    expect(await listIncidents()).toEqual([expect.objectContaining({ incident_id: 1, evidence: [], proposal: null })]);
    respond(200, { incident_id: 1, status: 'detected' });
    expect((await getIncident(1)).timeline).toEqual([]);
  });

  it.each([
    [404, { message: 'No such incident.' }, 'No such incident.'],
    [400, { message: ['reason must be text', 'reason is required'] }, 'reason must be text. reason is required'],
    [500, '<html>oops</html>', 'Something went wrong (status 500). Try again.'],
  ])('turns a %i answer into an ApiError', async (status, body, message) => {
    respond(status, body);
    await expect(getIncident(1)).rejects.toEqual(expect.objectContaining({ name: 'ApiError', status, message }));
  });

  it('reports an answer that is not an incident', async () => {
    respond(200, { hello: 'world' });
    await expect(getIncident(1)).rejects.toBeInstanceOf(ApiError);
    respond(200, { items: [] });
    await expect(listIncidents()).rejects.toThrow(/does not understand/);
  });

  it('reports a failed connection', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('failed'))));
    await expect(listIncidents()).rejects.toEqual(expect.objectContaining({ status: 0 }));
  });
});
