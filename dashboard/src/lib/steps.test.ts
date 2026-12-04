import { describe, expect, it } from 'vitest';
import { mergeSteps, parseStep } from './steps';

const step = (step_id: number, message = `step ${step_id}`) => ({ step_id, agent: 'investigator', message });

describe('timeline steps', () => {
  it('appear once each, in order, however often they arrive', () => {
    expect(mergeSteps([step(1), step(2)], [step(2), step(1), step(3)])).toEqual([step(1), step(2), step(3)]);
  });

  it('are read from a line of the stream, and anything else is ignored', () => {
    expect(parseStep(JSON.stringify(step(4)))).toEqual(step(4));
    for (const data of ['', 'ping', 'null', '{"step_id":"4"}', '{"agent":"a","message":"b"}']) {
      expect(parseStep(data)).toBeNull();
    }
  });
});
