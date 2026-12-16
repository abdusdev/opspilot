/** The shapes in contracts/incident_state.json. Names match the contract exactly. */

/** In the order of contracts/README.md. */
export const INCIDENT_STATUSES = [
  'detected',
  'investigating',
  'awaiting_approval',
  'executing',
  'resolved',
  'fix_ineffective',
  'rejected',
  'no_incident',
  'failed',
] as const;

export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

/** Usually low, medium or high. The contract does not list the values, so others are accepted. */
export type Level = 'low' | 'medium' | 'high' | (string & {});

export interface Signal {
  service: string;
  anomaly_score: number;
  window_start: string;
}

export interface MlHint {
  label: string;
  probability: number;
}

export interface Triage {
  service: string;
  severity: Level;
  type: string;
}

export interface Evidence {
  id: string;
  tool: string;
  summary: string;
}

export interface RootCause {
  component: string;
  explanation: string;
  evidence_ids: string[];
  confidence: Level;
}

export interface Proposal {
  action: string;
  target: string;
  reason: string;
  risk: Level;
  idempotency_key: string;
  /** Only for set_config: the setting and its new value (see contracts/api_endpoints.md). */
  key?: string | null;
  value?: string | null;
}

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface Approval {
  status: ApprovalStatus;
  by: string | null;
  at: string | null;
  reason: string | null;
}

export interface Verification {
  checked_at: string;
  summary: string;
}

/** One thing an agent did, for the timeline. */
export interface Step {
  step_id: number;
  agent: string;
  message: string;
}

/** Parts that have not happened yet are null (or empty, for evidence). */
export interface Incident {
  incident_id: number;
  status: IncidentStatus;
  /** null when a person's question started the investigation, not a detected anomaly. */
  signal: Signal | null;
  ml_hint: MlHint | null;
  triage: Triage | null;
  evidence: Evidence[];
  root_cause: RootCause | null;
  proposal: Proposal | null;
  approval: Approval | null;
  verification: Verification | null;
}

/**
 * What `GET /api/incidents` lists. The two extra fields are not in incident_state.json yet,
 * so they are shown when the API sends them and never required.
 */
export interface IncidentRecord extends Incident {
  created_at?: string | null;
  /** The question that started the investigation, if a person asked one. */
  question?: string | null;
}

/** `GET /api/incidents/:id` also returns the timeline. */
export interface IncidentDetail extends IncidentRecord {
  timeline: Step[];
}
