import type { IncidentRecord } from './types';

/** The service an incident is about: triage's answer, or until then where the anomaly was seen. */
export function serviceOf(incident: IncidentRecord): string | null {
  return incident.triage?.service ?? incident.signal?.service ?? null;
}

export function severityOf(incident: IncidentRecord): string | null {
  return incident.triage?.severity ?? null;
}

/** When it started, as well as the data can say. */
export function timeOf(incident: IncidentRecord): string | null {
  return incident.created_at ?? incident.signal?.window_start ?? null;
}

const millis = (incident: IncidentRecord) => Date.parse(timeOf(incident) ?? '') || 0;

export function newestFirst<T extends IncidentRecord>(incidents: T[]): T[] {
  return [...incidents].sort((a, b) => millis(b) - millis(a) || b.incident_id - a.incident_id);
}
