import { jwtVerify } from 'jose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_INCIDENTS } from '../sample/incidents';
import { INCIDENT_STATUSES, type IncidentDetail, type IncidentRecord } from '../types';
import { apiUrl, dataSource } from './config';
import { forward } from './forward';
import { createSampleStore } from '../sample/store';
import { matchRoute, type ApiRoute } from './routes';
import { sampleApi } from './sample-api';

describe('the data source setting', () => {
  it('is sample data unless the real API is chosen', () => {
    expect(dataSource({})).toBe('sample');
    expect(dataSource({ DASHBOARD_DATA: ' API ' })).toBe('api');
    expect(() => dataSource({ DASHBOARD_DATA: 'real' })).toThrow(/sample/);
  });

  it('takes the API address from OPSPILOT_API_URL', () => {
    expect(apiUrl({})).toBe('http://localhost:4100');
    expect(apiUrl({ OPSPILOT_API_URL: 'http://opspilot-api:4100/' })).toBe('http://opspilot-api:4100');
  });
});

describe('the sample incidents', () => {
  it('use every status and each have their own ID', () => {
    expect(new Set(SAMPLE_INCIDENTS.map((one) => one.status))).toEqual(new Set(INCIDENT_STATUSES));
    expect(new Set(SAMPLE_INCIDENTS.map((one) => one.incident_id)).size).toBe(SAMPLE_INCIDENTS.length);
  });

  it('cover the four faults and a run with none', () => {
    const labels = SAMPLE_INCIDENTS.map((one) => one.ml_hint?.label);
    expect(labels).toEqual(
      expect.arrayContaining(['redis_timeout', 'db_pool_exhaustion', 'bad_deploy', 'slow_query']),
    );
    expect(SAMPLE_INCIDENTS.some((one) => one.status === 'no_incident')).toBe(true);
  });

  it('only cite evidence they have', () => {
    for (const { evidence, root_cause } of SAMPLE_INCIDENTS) {
      const ids = evidence.map((item) => item.id);
      for (const cited of root_cause?.evidence_ids ?? []) expect(ids).toContain(cited);
    }
  });

  const sam = { email: 'sam@example.test', name: 'Sam' };
  const ask = (route: ApiRoute, body?: object) =>
    sampleApi(
      new Request('http://dashboard.test', body ? { method: 'POST', body: JSON.stringify(body) } : undefined),
      route,
      sam,
      createSampleStore(),
    );

  it('are listed newest first, without timelines', async () => {
    const list = (await (await ask({ name: 'list' })).json()) as (IncidentRecord & { timeline?: unknown })[];
    const times = list.map((one) => Date.parse(one.created_at ?? ''));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(list.every((one) => one.timeline === undefined)).toBe(true);
  });

  it('can be read one at a time', async () => {
    const found = (await (await ask({ name: 'detail', id: 12 })).json()) as IncidentDetail;
    expect(found.proposal?.target).toBe('redis');
    expect(found.timeline.length).toBeGreaterThan(0);
    expect((await ask({ name: 'detail', id: 999 })).status).toBe(404);
  });

  it('answer a question as the API would', async () => {
    const response = await ask({ name: 'ask' }, { question: 'Why is checkout slow?' });
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ incident_id: 15 });
    expect((await ask({ name: 'ask' }, { question: '  ' })).status).toBe(400);
  });

  it('answer decisions as the API would', async () => {
    expect((await ask({ name: 'reject', id: 12 }, { reason: 'Later' })).status).toBe(202);
    expect((await ask({ name: 'reject', id: 12 }, {})).status).toBe(400);
    expect((await ask({ name: 'approve', id: 12 })).status).toBe(202);
    expect((await ask({ name: 'approve', id: 10 })).status).toBe(409);
  });
});

describe('calls the browser may make', () => {
  it('are the ones the contract gives the dashboard', () => {
    expect(matchRoute('GET', ['incidents'])).toEqual({ name: 'list' });
    expect(matchRoute('GET', ['incidents', '12'])).toEqual({ name: 'detail', id: 12 });
    expect(matchRoute('GET', ['incidents', '12', 'stream'])).toEqual({ name: 'stream', id: 12 });
    expect(matchRoute('POST', ['incidents', '12', 'approve'])).toEqual({ name: 'approve', id: 12 });
    expect(matchRoute('POST', ['incidents', '12', 'reject'])).toEqual({ name: 'reject', id: 12 });
    expect(matchRoute('POST', ['ask'])).toEqual({ name: 'ask' });
  });

  it.each([
    ['GET', ['internal', 'incidents']],
    ['POST', ['internal', 'incidents', '12', 'result']],
    ['GET', ['metrics']],
    ['GET', ['incidents', '..']],
    ['GET', ['incidents', '12', 'approve']],
    ['POST', ['incidents', '12', 'stream']],
    ['POST', ['incidents', '12', 'approve', 'again']],
    ['POST', ['incidents']],
    ['GET', ['ask']],
  ] as const)('exclude %s %j', (method, path) => {
    expect(matchRoute(method, [...path])).toBeNull();
  });
});

describe('passing a call to the API', () => {
  afterEach(() => vi.unstubAllGlobals());
  const get = () => new Request('http://dashboard.test/api/incidents/5');
  const secret = 'only-for-these-tests-0123456789abcdef';
  const env = { DASHBOARD_API_SECRET: secret };
  const user = { email: 'sam@example.test', name: 'Sam' };
  const call = (request: Request, route: ApiRoute) => forward(request, route, user, env);

  function upstream(response: () => Promise<Response>) {
    const fetched = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() => response());
    vi.stubGlobal('fetch', fetched);
    return fetched;
  }

  it('returns the status and body the API answered with', async () => {
    const fetched = upstream(async () => Response.json({ message: 'No such incident.' }, { status: 404 }));
    const response = await call(get(), { name: 'detail', id: 5 });
    expect(fetched.mock.calls[0][0]).toBe('http://localhost:4100/api/incidents/5');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ message: 'No such incident.' });
  });

  it('says who is calling, with a token the API can check', async () => {
    const fetched = upstream(async () => Response.json([]));
    await call(get(), { name: 'list' });
    const token = new Headers(fetched.mock.calls[0][1].headers).get('authorization')?.replace('Bearer ', '') ?? '';
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), { audience: 'opspilot-api' });
    expect(payload.sub).toBe('sam@example.test');
    expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(60);
  });

  it('calls nothing without a secret to sign with', async () => {
    const fetched = upstream(async () => Response.json([]));
    expect((await forward(get(), { name: 'list' }, user, { DASHBOARD_API_SECRET: 'short' })).status).toBe(503);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('sends the body of a POST, but not headers the browser chose', async () => {
    const fetched = upstream(async () => Response.json({ incident_id: 5 }, { status: 202 }));
    const request = new Request('http://dashboard.test/api/incidents/5/reject', {
      method: 'POST',
      headers: { authorization: 'Bearer made-up', cookie: 'a=b' },
      body: '{"reason":"no"}',
    });
    await call(request, { name: 'reject', id: 5 });
    const [url, init] = fetched.mock.calls[0];
    expect(url).toBe('http://localhost:4100/api/incidents/5/reject');
    expect(init.body).toBe('{"reason":"no"}');
    expect([...new Headers(init.headers).keys()]).toEqual(['accept', 'authorization', 'content-type']);
    expect(new Headers(init.headers).get('authorization')).not.toBe('Bearer made-up');
  });

  it('refuses a very large body', async () => {
    const fetched = upstream(async () => Response.json({}));
    const request = new Request('http://dashboard.test/api/ask', { method: 'POST', body: 'x'.repeat(10_001) });
    expect((await call(request, { name: 'ask' })).status).toBe(413);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('says so when the API cannot be reached', async () => {
    upstream(async () => Promise.reject(new TypeError('connect refused')));
    const response = await call(get(), { name: 'list' });
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ message: expect.stringMatching(/not reachable/) });
  });
});
