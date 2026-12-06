import type { IncidentRecord, IncidentStatus } from './types';
import type { StageState } from '@/components/stage';

export type StageName = 'evidence' | 'cause' | 'fix' | 'result';

/** Statuses after which nothing more will be added. */
const FINISHED: IncidentStatus[] = ['resolved', 'fix_ineffective', 'rejected', 'no_incident', 'failed'];

export function isFinished(status: IncidentStatus): boolean {
  return FINISHED.includes(status);
}

/**
 * Where each step of an incident stands. While the incident is open, the first step without
 * anything in it is the one being worked on; after it is finished, empty steps never happened.
 */
export function stageStates(incident: IncidentRecord): Record<StageName, StageState> {
  const filled: [StageName, boolean][] = [
    ['evidence', incident.evidence.length > 0],
    ['cause', incident.root_cause !== null],
    ['fix', incident.proposal !== null],
    ['result', incident.verification !== null],
  ];
  const finished = isFinished(incident.status);
  // A proposal is not behind us while it waits for a person.
  const current =
    incident.status === 'awaiting_approval' ? 'fix' : finished ? undefined : filled.find(([, has]) => !has)?.[0];

  return Object.fromEntries(
    filled.map(([name, has]) => [name, name === current ? 'now' : has ? 'done' : finished ? 'skipped' : 'later']),
  ) as Record<StageName, StageState>;
}
