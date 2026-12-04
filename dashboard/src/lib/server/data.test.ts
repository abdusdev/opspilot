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
  it('are the list and one incident', () => {
    expect(matchRoute('GET', ['incidents'])).toEqual({ name: 'list' });
    expect(matchRoute('GET', ['incidents', '12'])).toEqual({ name: 'detail', id: 12 });
  });

  it.each([
    ['GET', ['internal', 'incidents']],
    ['GET', ['metrics']],
    ['GET', ['incidents', '..']],
    ['GET', ['incidents', '12', 'anything']],
    ['POST', ['incidents']],
  ])('exclude %s %j', (method, path) => {
    expect(matchRoute(method, path)).toBeNull();
  });
});

describe('passing a call to the API', () => {
  afterEach(() => vi.unstubAllGlobals());
  const request = new Request('http://dashboard.test/api/incidents');

  it('returns the status and body the API answered with', async () => {
    const fetched = vi.fn(async () => Response.json({ message: 'No such incident.' }, { status: 404 }));
    vi.stubGlobal('fetch', fetched);
    const response = await forward(request, ['incidents', '5']);
    expect(fetched).toHaveBeenCalledWith('http://localhost:4100/api/incidents/5', expect.anything());
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ message: 'No such incident.' });
  });

  it('says so when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('connect refused'))));
    const response = await forward(request, ['incidents']);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ message: expect.stringMatching(/not reachable/) });
  });
});
