import { describe, expect, it } from 'vitest';
import { formatTime } from './format';
import { newestFirst, serviceOf, severityOf, timeOf } from './incident';
import { parseRecord } from './parse';
import { severityBars, statusLabel, statusStyle, STATUS_LABELS, STATUS_STYLES } from './status';
import { INCIDENT_STATUSES } from './types';

const incident = (id: number, parts: object = {}) => parseRecord({ incident_id: id, status: 'detected', ...parts })!;
const signal = { service: 'payments', anomaly_score: 0.9, window_start: '2026-11-25T20:14:00Z' };

describe('what a row shows', () => {
  it('prefers triage to the signal for the service', () => {
    expect(serviceOf(incident(1, { signal }))).toBe('payments');
    expect(serviceOf(incident(1, { signal, triage: { service: 'orders', severity: 'low' } }))).toBe('orders');
    expect(serviceOf(incident(1))).toBeNull();
    expect(severityOf(incident(1))).toBeNull();
  });

  it('uses the signal’s time when there is no creation time', () => {
    expect(timeOf(incident(1, { signal }))).toBe(signal.window_start);
    expect(formatTime(signal.window_start)).toMatch(/2026/);
    expect(formatTime(null)).toBe('—');
    expect(formatTime('not a date')).toBe('—');
  });

  it('orders newest first, and by ID when times are equal or missing', () => {
    const list = [
      incident(1, { created_at: '2026-01-03T00:00:00Z' }),
      incident(2),
      incident(3),
      incident(4, { created_at: '2026-01-01T00:00:00Z' }),
    ];
    expect(newestFirst(list).map((one) => one.incident_id)).toEqual([1, 4, 3, 2]);
  });

  it('has wording for every status, and shows an unknown one readably', () => {
    expect(Object.keys(STATUS_LABELS)).toEqual([...INCIDENT_STATUSES]);
    expect(statusLabel('awaiting_approval')).toBe('Awaiting approval');
    expect(statusLabel('on_hold')).toBe('On hold');
  });
});

describe('badges', () => {
  it('tell every status apart without colour, by its shape and its words', () => {
    const shapes = INCIDENT_STATUSES.map((status) => STATUS_STYLES[status].icon);
    expect(new Set(shapes).size).toBe(INCIDENT_STATUSES.length);
    expect(new Set(Object.values(STATUS_LABELS)).size).toBe(INCIDENT_STATUSES.length);
    expect(statusStyle('on_hold').tone).toBe('idle');
  });

  it('tell severity levels apart by the number of bars', () => {
    expect(['low', 'medium', 'high', 'strange'].map(severityBars)).toEqual([1, 2, 3, 0]);
  });
});
