import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getIncident, listIncidents } from './api';

/**
 * Answers recorded from the real OpsPilot API (opspilot-api on a real database), so these tests fail if the
 * API's answers and the dashboard stop fitting. To record again, see "Running against the real API" in the README.
 */
const recorded = (name: string): unknown => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));

function respondWith(body: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(body)));
}

describe('answers recorded from the real API', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows a resolved incident with everything it learned', async () => {
    respondWith(recorded('api-resolved.json'));
    const incident = await getIncident(1);
    expect(incident.status).toBe('resolved');
    expect(incident.evidence.map((item) => item.id)).toEqual(['E1', 'E2']);
    expect(incident.root_cause?.evidence_ids).toEqual(['E1', 'E2']);
    expect(incident.proposal).toEqual(expect.objectContaining({ action: 'set_config', target: 'orders', key: 'DB_POOL_MAX', value: '20' }));
    expect(incident.approval).toEqual(expect.objectContaining({ status: 'approved', by: 'tester@example.com' }));
    expect(incident.verification?.summary).toContain('back to 0.2 s');
    expect(incident.timeline).toEqual([expect.objectContaining({ step_id: 1, agent: 'triage' })]);
    expect(incident.created_at).toEqual(expect.any(String));
  });

  it('shows an incident that a question started, which has no signal yet', async () => {
    respondWith(recorded('api-question.json'));
    const incident = await getIncident(10);
    expect(incident.question).toBe('Why is checkout slow?');
    expect(incident).toEqual(expect.objectContaining({ signal: null, ml_hint: null, triage: null, root_cause: null, proposal: null }));
    expect(incident.evidence).toEqual([]);
  });

  it('lists every status the API can give, newest first', async () => {
    respondWith(recorded('api-list.json'));
    const incidents = await listIncidents();
    const ids = incidents.map((incident) => incident.incident_id);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
    expect(new Set(incidents.map((incident) => incident.status))).toEqual(
      new Set(['detected', 'investigating', 'awaiting_approval', 'executing', 'resolved', 'fix_ineffective', 'rejected', 'no_incident', 'failed']),
    );
  });
});
