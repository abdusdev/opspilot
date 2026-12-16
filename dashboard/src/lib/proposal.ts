import { formatTime } from './format';
import { words } from './status';
import type { Approval, IncidentStatus, Proposal } from './types';

const VERBS: Record<string, (target: string) => string> = {
  restart_container: (target) => `Restart ${target}`,
  rollback_service: (target) => `Roll back ${target}`,
  set_config: (target) => `Change a setting of ${target}`,
};

/** The setting a set_config would change, as "DB_POOL_MAX=20", or null when there is none. */
export function settingText({ action, key, value }: Proposal): string | null {
  return action === 'set_config' && key && value ? `${key}=${value}` : null;
}

/** What would happen, in plain words: "Restart redis". */
export function actionPhrase(proposal: Proposal): string {
  const { action, target, key, value } = proposal;
  if (settingText(proposal)) return `Set ${key} to ${value} on ${target}`;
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
