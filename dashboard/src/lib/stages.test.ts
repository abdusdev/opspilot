import { describe, expect, it } from 'vitest';
import { SAMPLE_INCIDENTS } from './sample/incidents';
import { stageStates } from './stages';

const of = (id: number) => stageStates(SAMPLE_INCIDENTS.find((one) => one.incident_id === id)!);

describe('where each step stands', () => {
  it('starts with gathering evidence', () => {
    expect(of(14)).toEqual({ evidence: 'now', cause: 'later', fix: 'later', result: 'later' });
  });

  it('moves on to the cause once there is evidence', () => {
    expect(of(13)).toEqual({ evidence: 'done', cause: 'now', fix: 'later', result: 'later' });
  });

  it('stops at the fix while a person decides', () => {
    expect(of(12)).toEqual({ evidence: 'done', cause: 'done', fix: 'now', result: 'later' });
  });

  it('waits for the result while the fix is applied', () => {
    expect(of(11)).toEqual({ evidence: 'done', cause: 'done', fix: 'done', result: 'now' });
  });

  it('marks what never happened on a finished incident', () => {
    expect(of(10)).toEqual({ evidence: 'done', cause: 'done', fix: 'done', result: 'done' });
    expect(of(7)).toEqual({ evidence: 'done', cause: 'skipped', fix: 'skipped', result: 'skipped' });
    expect(of(6)).toEqual({ evidence: 'skipped', cause: 'skipped', fix: 'skipped', result: 'skipped' });
  });
});
