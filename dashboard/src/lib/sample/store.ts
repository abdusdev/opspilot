import { actionPhrase } from '../proposal';
import type { IncidentDetail } from '../types';
import { SAMPLE_INCIDENTS } from './incidents';

/** How long the made-up fix takes before it is verified. */
export const APPLY_MS = 6000;

export type Outcome = { ok: true } | { ok: false; status: 400 | 404 | 409; message: string };

const NOT_FOUND: Outcome = { ok: false, status: 404, message: 'No such incident.' };

function addStep(incident: IncidentDetail, agent: string, message: string): void {
  incident.timeline.push({ step_id: incident.timeline.length + 1, agent, message });
}

/**
 * The sample incidents as something that can change, behaving like the API in contracts/api_endpoints.md.
 * It lives in memory, so restarting the dashboard puts everything back.
 */
export function createSampleStore(now: () => number = Date.now) {
  const incidents = structuredClone(SAMPLE_INCIDENTS);
  const approvedAt = new Map<number, number>();

  /** Moves an incident on to wherever it would be by now. Nothing runs in the background. */
  function advance(incident: IncidentDetail): IncidentDetail {
    const started = approvedAt.get(incident.incident_id);
    if (started !== undefined && incident.status === 'executing' && now() - started >= APPLY_MS) {
      const target = incident.proposal?.target ?? 'the service';
      incident.status = 'resolved';
      incident.verification = { checked_at: new Date(now()).toISOString(), summary: `${target} is back to normal` };
      addStep(incident, 'remediation', 'Verified: the symptoms are gone');
    }
    return incident;
  }

  const find = (id: number) => {
    const incident = incidents.find((one) => one.incident_id === id);
    return incident && advance(incident);
  };

  /** The incident a decision is about, or why it cannot be decided. */
  function awaiting(id: number): IncidentDetail | Outcome {
    const incident = find(id);
    if (!incident) return NOT_FOUND;
    return incident.status === 'awaiting_approval' && incident.proposal
      ? incident
      : { ok: false, status: 409, message: 'This incident is not waiting for approval.' };
  }

  return {
    list: () => incidents.map(advance),
    find,

    approve(id: number, by: string): Outcome {
      const incident = awaiting(id);
      if ('ok' in incident) return incident;
      incident.status = 'executing';
      incident.approval = { status: 'approved', by, at: new Date(now()).toISOString(), reason: null };
      approvedAt.set(id, now());
      addStep(incident, 'remediation', `Approved: ${actionPhrase(incident.proposal!).toLowerCase()}`);
      return { ok: true };
    },

    /** Nothing is run when a fix is rejected. */
    reject(id: number, by: string, reason: string): Outcome {
      if (!reason.trim()) return { ok: false, status: 400, message: 'A reason is required.' };
      const incident = awaiting(id);
      if ('ok' in incident) return incident;
      incident.status = 'rejected';
      incident.approval = { status: 'rejected', by, at: new Date(now()).toISOString(), reason: reason.trim() };
      addStep(incident, 'remediation', 'Rejected: nothing was run');
      return { ok: true };
    },
  };
}

export type SampleStore = ReturnType<typeof createSampleStore>;

// Kept on globalThis, so that every request sees the same incidents.
const shared = globalThis as { opspilotSample?: SampleStore };

export function sampleStore(): SampleStore {
  return (shared.opspilotSample ??= createSampleStore());
}
