import { serviceOf } from './incident';
import { words } from './status';
import type { IncidentRecord, MlHint } from './types';

/** A headline that says what happened, as far as it is known yet. */
export function titleOf(incident: IncidentRecord): string {
  const { triage, question } = incident;
  if (triage?.type && triage.service) return `${words(triage.type)} in ${triage.service}`;
  if (question) return question;
  const service = serviceOf(incident);
  return service ? `Something unusual in ${service}` : `Incident ${incident.incident_id}`;
}

export function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}

/** "redis_timeout, 84% likely". */
export function hintText({ label, probability }: MlHint): string {
  return `${words(label)}, ${percent(probability)} likely`;
}
