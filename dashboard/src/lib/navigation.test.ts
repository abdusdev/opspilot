import { describe, expect, it } from 'vitest';
import { isCurrent } from './navigation';

describe('isCurrent', () => {
  it('marks Incidents on the list and on one incident', () => {
    expect(isCurrent('/', '/')).toBe(true);
    expect(isCurrent('/incidents/12', '/')).toBe(true);
    expect(isCurrent('/ask', '/')).toBe(false);
  });

  it('marks Ask only on the Ask page', () => {
    expect(isCurrent('/ask', '/ask')).toBe(true);
    expect(isCurrent('/asking', '/ask')).toBe(false);
    expect(isCurrent('/', '/ask')).toBe(false);
  });
});
