import { actionPhrase } from '../proposal';
import type { IncidentDetail } from '../types';
import { SAMPLE_INCIDENTS } from './incidents';

/** How long the made-up fix takes before it is verified. */
export const APPLY_MS = 6000;

/** The time between the made-up agents' steps while an investigation is being watched. */
export const STEP_MS = 2000;

/** A change to an incident that is due at a time. */
interface Due {
  at: number;
  run: (incident: IncidentDetail) => void;
}

export type Outcome = { ok: true } | { ok: false; status: 400 | 404 | 409; message: string };

/** The rest of the story of incident 13. */
const badDeployInvestigation: [delay: number, run: Due['run']][] = [
  [
    STEP_MS,
    (incident) => {
      incident.evidence.push({ id: 'E2', tool: 'search_logs', summary: "97 x 'Charge failed in payments v2'" });
      addStep(incident, 'investigator', 'Every error names the v2 release');
    },
  ],
  [
    STEP_MS * 2,
    (incident) => {
      incident.root_cause = {
        component: 'payments release v2',
        explanation: 'Errors began when payments v2 started and every error names that release.',
        evidence_ids: ['E1', 'E2'],
        confidence: 'high',
      };
      addStep(incident, 'root_cause', 'The new release of payments is failing');
    },
  ],
  [
    STEP_MS * 3,
    (incident) => {
      incident.status = 'awaiting_approval';
      incident.proposal = {
        action: 'rollback_service',
        target: 'payments',
        reason: 'Return to v1 (runbook: bad release)',
        risk: 'medium',
        idempotency_key: 'incident-13:rollback_service:payments',
      };
      incident.approval = { status: 'pending', by: null, at: null, reason: null };
      addStep(incident, 'remediation', 'Proposing to roll payments back');
    },
  ],
];

/** What happens after a question is asked of the sample data. */
const questionInvestigation: [delay: number, run: Due['run']][] = [
  [
    STEP_MS,
    (incident) => {
      incident.evidence.push({ id: 'E1', tool: 'get_latency', summary: 'Latency is the same as 30 minutes ago' });
      addStep(incident, 'investigator', 'Comparing latency with 30 minutes ago');
    },
  ],
  [
    STEP_MS * 2,
    (incident) => {
      incident.evidence.push({ id: 'E2', tool: 'get_error_rate', summary: 'No errors in any service' });
      addStep(incident, 'investigator', 'Checking error rates');
    },
  ],
  [
    STEP_MS * 3,
    (incident) => {
      incident.status = 'no_incident';
      addStep(incident, 'root_cause', 'Nothing is wrong (sample data always answers so)');
    },
  ],
];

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
  const pending = new Map<number, Due[]>();

  function schedule(id: number, ...changes: [delay: number, run: Due['run']][]): void {
    pending.set(id, changes.map(([delay, run]) => ({ at: now() + delay, run })));
  }

  /** Moves an incident on to wherever it would be by now. Nothing runs in the background. */
  function advance(incident: IncidentDetail): IncidentDetail {
    const due = pending.get(incident.incident_id);
    while (due?.[0] && due[0].at <= now()) due.shift()?.run(incident);
    return incident;
  }

  function verify(incident: IncidentDetail): void {
    const target = incident.proposal?.target ?? 'the service';
    incident.status = 'resolved';
    incident.verification = { checked_at: new Date(now()).toISOString(), summary: `${target} is back to normal` };
    addStep(incident, 'remediation', 'Verified: the symptoms are gone');
  }

  const watched = new Set<number>();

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
    /** Starts a made-up investigation of a question. It finds nothing wrong. Returns its ID. */
    ask(question: string): number {
      const id = Math.max(...incidents.map((one) => one.incident_id)) + 1;
      incidents.unshift({
        incident_id: id,
        status: 'investigating',
        created_at: new Date(now()).toISOString(),
        question,
        signal: null,
        ml_hint: null,
        triage: null,
        evidence: [],
        root_cause: null,
        proposal: null,
        approval: null,
        verification: null,
        timeline: [{ step_id: 1, agent: 'triage', message: 'Question received' }],
      });
      schedule(id, ...questionInvestigation);
      return id;
    },

    // The newest are at the front.
    list: () => incidents.map(advance),
    find,

    /** The unfinished investigation in the samples plays out once somebody watches it. */
    watch(id: number): void {
      const incident = find(id);
      if (watched.has(id) || id !== 13 || incident?.status !== 'investigating') return;
      watched.add(id);
      schedule(id, ...badDeployInvestigation);
    },

    approve(id: number, by: string): Outcome {
      const incident = awaiting(id);
      if ('ok' in incident) return incident;
      incident.status = 'executing';
      incident.approval = { status: 'approved', by, at: new Date(now()).toISOString(), reason: null };
      addStep(incident, 'remediation', `Approved: ${actionPhrase(incident.proposal!).toLowerCase()}`);
      schedule(
        id,
        [APPLY_MS / 2, (one) => addStep(one, 'remediation', 'Checking whether the symptoms are gone')],
        [APPLY_MS, verify],
      );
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
