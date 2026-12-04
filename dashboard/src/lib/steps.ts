import type { Step } from './types';

/** One `data:` line of the stream. Anything that is not a step is ignored. */
export function parseStep(data: string): Step | null {
  try {
    const step = JSON.parse(data) as Partial<Step> | null;
    return typeof step?.step_id === 'number' && typeof step.agent === 'string' && typeof step.message === 'string'
      ? { step_id: step.step_id, agent: step.agent, message: step.message }
      : null;
  } catch {
    return null;
  }
}

/**
 * Every step once, in order. A step is identified by step_id, so the same one arriving again,
 * from the stream after reconnecting or from reloading the incident, changes nothing.
 */
export function mergeSteps(...lists: Step[][]): Step[] {
  const byId = new Map(lists.flat().map((step) => [step.step_id, step]));
  return [...byId.values()].sort((a, b) => a.step_id - b.step_id);
}
