import { afterEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_INCIDENTS } from '../sample/incidents';
import { INCIDENT_STATUSES, type IncidentDetail, type IncidentRecord } from '../types';
import { apiUrl, dataSource } from './config';
import { forward } from './forward';
import { matchRoute } from './routes';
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

  it('are listed newest first, without timelines', async () => {
    const list = (await sampleApi({ name: 'list' }).json()) as (IncidentRecord & { timeline?: unknown })[];
    const times = list.map((one) => Date.parse(one.created_at ?? ''));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(list.every((one) => one.timeline === undefined)).toBe(true);
  });

  it('can be read one at a time', async () => {
    const found = (await sampleApi({ name: 'detail', id: 12 }).json()) as IncidentDetail;
    expect(found.proposal?.target).toBe('redis');
    expect(found.timeline.length).toBeGreaterThan(0);
    expect(sampleApi({ name: 'detail', id: 999 }).status).toBe(404);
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

  function upstream(response: () => Promise<Response>) {
    const fetched = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() => response());
    vi.stubGlobal('fetch', fetched);
    return fetched;
  }

  it('returns the status and body the API answered with', async () => {
    const fetched = upstream(async () => Response.json({ message: 'No such incident.' }, { status: 404 }));
    const response = await forward(get(), { name: 'detail', id: 5 });
    expect(fetched.mock.calls[0][0]).toBe('http://localhost:4100/api/incidents/5');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ message: 'No such incident.' });
  });

  it('sends the body of a POST, but not headers the browser chose', async () => {
    const fetched = upstream(async () => Response.json({ incident_id: 5 }, { status: 202 }));
    const request = new Request('http://dashboard.test/api/incidents/5/reject', {
      method: 'POST',
      headers: { authorization: 'Bearer made-up', cookie: 'a=b' },
      body: '{"reason":"no"}',
    });
    await forward(request, { name: 'reject', id: 5 });
    const [url, init] = fetched.mock.calls[0];
    expect(url).toBe('http://localhost:4100/api/incidents/5/reject');
    expect(init.body).toBe('{"reason":"no"}');
    expect([...new Headers(init.headers).keys()]).toEqual(['accept', 'content-type']);
  });

  it('refuses a very large body', async () => {
    const fetched = upstream(async () => Response.json({}));
    const request = new Request('http://dashboard.test/api/ask', { method: 'POST', body: 'x'.repeat(10_001) });
    expect((await forward(request, { name: 'ask' })).status).toBe(413);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('says so when the API cannot be reached', async () => {
    upstream(async () => Promise.reject(new TypeError('connect refused')));
    const response = await forward(get(), { name: 'list' });
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ message: expect.stringMatching(/not reachable/) });
  });
});
