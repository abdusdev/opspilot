import type { IncidentStatus } from './types';

export const STATUS_LABELS: Record<IncidentStatus, string> = {
  detected: 'Detected',
  investigating: 'Investigating',
  awaiting_approval: 'Awaiting approval',
  executing: 'Applying fix',
  resolved: 'Resolved',
  fix_ineffective: 'Fix did not work',
  rejected: 'Rejected',
  no_incident: 'No problem found',
  failed: 'Failed',
};

/** A status the contract does not know yet is shown as the API wrote it. */
export function statusLabel(status: string): string {
  return STATUS_LABELS[status as IncidentStatus] ?? words(status);
}

/** "slow_query" becomes "Slow query". For names the dashboard has no wording of its own for. */
export function words(value: string): string {
  const text = value.replace(/_/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
