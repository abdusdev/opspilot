import { describe, expect, it } from 'vitest';
import { outcomeOf } from './result';
import { INCIDENT_STATUSES } from './types';

describe('the result of an incident', () => {
  it('is told apart for a running, working, ineffective and failed fix', () => {
    const shown = (['executing', 'resolved', 'fix_ineffective', 'failed'] as const).map(outcomeOf);
    expect(new Set(shown.map((outcome) => outcome.text)).size).toBe(4);
    expect(shown.map((outcome) => outcome.tone)).toEqual(['info', 'good', 'bad', 'bad']);
  });

  it('has something to say for every status', () => {
    for (const status of INCIDENT_STATUSES) expect(outcomeOf(status).text).not.toBe('');
  });
});
