import type { IncidentDetail, IncidentRecord } from './types';

/**
 * Fills in what a response leaves out, so screens never meet a missing field.
 * Returns null if it is not an incident at all.
 */
export function parseRecord(value: unknown): IncidentRecord | null {
  if (typeof value !== 'object' || value === null) return null;
  const incident = value as Partial<IncidentRecord>;
  if (typeof incident.incident_id !== 'number' || typeof incident.status !== 'string') return null;

  return {
    incident_id: incident.incident_id,
    status: incident.status,
    created_at: incident.created_at ?? null,
    question: incident.question ?? null,
    signal: incident.signal ?? null,
    ml_hint: incident.ml_hint ?? null,
    triage: incident.triage ?? null,
    evidence: Array.isArray(incident.evidence) ? incident.evidence : [],
    root_cause: incident.root_cause
      ? { ...incident.root_cause, evidence_ids: incident.root_cause.evidence_ids ?? [] }
      : null,
    proposal: incident.proposal ?? null,
    approval: incident.approval ?? null,
    verification: incident.verification ?? null,
  };
}

export function parseDetail(value: unknown): IncidentDetail | null {
  const record = parseRecord(value);
  if (!record) return null;
  const { timeline } = value as Partial<IncidentDetail>;
  return { ...record, timeline: Array.isArray(timeline) ? timeline : [] };
}
