import { describe, expect, it } from 'vitest';
import { parseIncidentId } from './incident-id';

describe('parseIncidentId', () => {
  it('reads a positive whole number', () => {
    expect(parseIncidentId('12')).toBe(12);
  });

  it.each(['0', '-1', '1.5', 'abc', '', '012', '1234567890', '12/approve'])('rejects %j', (value) => {
    expect(parseIncidentId(value)).toBeNull();
  });
});
