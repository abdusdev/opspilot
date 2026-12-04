import { describe, expect, it } from 'vitest';
import { applyFilters, emptyReason, filterQuery, readFilters, serviceOptions } from './filters';
import { SAMPLE_INCIDENTS } from './sample/incidents';

const ids = (filters: Parameters<typeof applyFilters>[1]) =>
  applyFilters(SAMPLE_INCIDENTS, filters).map((one) => one.incident_id);

describe('filters', () => {
  it('narrow by status, by service, and by both', () => {
    expect(ids({ status: '', service: '' })).toHaveLength(SAMPLE_INCIDENTS.length);
    expect(ids({ status: 'awaiting_approval', service: '' })).toEqual([12]);
    expect(ids({ status: '', service: 'payments' })).toEqual([13, 12, 8]);
    expect(ids({ status: 'rejected', service: 'payments' })).toEqual([8]);
    expect(ids({ status: 'rejected', service: 'orders' })).toEqual([]);
  });

  it('are kept in the address', () => {
    const filters = { status: 'resolved', service: 'orders' };
    expect(filterQuery(filters)).toBe('?status=resolved&service=orders');
    expect(readFilters(new URLSearchParams(filterQuery(filters)))).toEqual(filters);
    expect(filterQuery({ status: '', service: '' })).toBe('');
  });

  it('offer the services that have incidents', () => {
    expect(serviceOptions(SAMPLE_INCIDENTS, '')).toEqual(['gateway', 'orders', 'payments']);
    expect(serviceOptions([], 'redis')).toEqual(['redis']);
  });

  it('explain an empty result', () => {
    expect(emptyReason({ status: 'no_incident', service: 'orders' })).toBe(
      'No incidents have status “No problem found” and service “orders”.',
    );
  });
});
