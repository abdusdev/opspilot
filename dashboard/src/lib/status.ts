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

/** What kind of news a status is. It picks the badge's colour, on top of its icon and words. */
export type Tone = 'info' | 'gate' | 'good' | 'bad' | 'idle';

export interface StatusStyle {
  tone: Tone;
  /** SVG path in a 16 by 16 box, drawn as a line. Each status has its own shape. */
  icon: string;
}

export const STATUS_STYLES: Record<IncidentStatus, StatusStyle> = {
  detected: { tone: 'info', icon: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2m0 5v2' },
  investigating: { tone: 'info', icon: 'M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9m3.2 7.7 3.3 3.3' },
  awaiting_approval: { tone: 'gate', icon: 'M8 1.5 14.5 8 8 14.5 1.5 8z' },
  executing: { tone: 'info', icon: 'M13 6.5A5.2 5.2 0 0 0 3.6 5M3 9.5A5.2 5.2 0 0 0 12.4 11M3.2 2v3.2h3.2M12.8 14v-3.2H9.6' },
  resolved: { tone: 'good', icon: 'm2.5 8.5 3.5 3.5 7.5-8' },
  fix_ineffective: { tone: 'bad', icon: 'M8 2 14.5 13.5h-13zM8 6.5v3m0 1.8v.2' },
  rejected: { tone: 'idle', icon: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2M3.8 3.8l8.4 8.4' },
  no_incident: { tone: 'idle', icon: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2M5 8h6' },
  failed: { tone: 'bad', icon: 'M3.5 3.5l9 9m0-9-9 9' },
};

export function statusStyle(status: string): StatusStyle {
  return STATUS_STYLES[status as IncidentStatus] ?? { tone: 'idle', icon: 'M3 8h10' };
}

const SEVERITY_BARS: Record<string, number> = { low: 1, medium: 2, high: 3 };

/** How many of three bars to fill. An unknown severity fills none and is still named in words. */
export function severityBars(severity: string): number {
  return SEVERITY_BARS[severity] ?? 0;
}

/** "slow_query" becomes "Slow query". For names the dashboard has no wording of its own for. */
export function words(value: string): string {
  const text = value.replace(/_/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
