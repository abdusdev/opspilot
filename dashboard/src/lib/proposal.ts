import { formatTime } from './format';
import { words } from './status';
import type { Approval, IncidentStatus, Proposal } from './types';

const VERBS: Record<string, (target: string) => string> = {
  restart_container: (target) => `Restart ${target}`,
  rollback_service: (target) => `Roll back ${target}`,
  set_config: (target) => `Change a setting of ${target}`,
};

/** What would happen, in plain words: "Restart redis". */
export function actionPhrase({ action, target }: Proposal): string {
  return VERBS[action]?.(target) ?? `${words(action)} on ${target}`;
}

/** Where the decision about a proposed fix stands. */
export function approvalText(approval: Approval | null, status: IncidentStatus): string {
  if (!approval || approval.status === 'pending') {
    return status === 'awaiting_approval' ? 'Waiting for a person to decide' : 'Not decided';
  }
  const who = approval.by ? ` by ${approval.by}` : '';
  const when = approval.at ? ` on ${formatTime(approval.at)}` : '';
  return `${words(approval.status)}${who}${when}`;
}
