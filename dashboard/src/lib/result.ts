import type { IncidentStatus } from './types';
import type { Tone } from './status';

export interface Outcome {
  text: string;
  tone: Tone;
}

/** What to say about the result of an incident that has got this far. */
export function outcomeOf(status: IncidentStatus): Outcome {
  switch (status) {
    case 'executing':
      return { tone: 'info', text: 'The fix is being applied. The result appears here once it has been checked.' };
    case 'resolved':
      return { tone: 'good', text: 'The fix worked.' };
    case 'fix_ineffective':
      return { tone: 'bad', text: 'The fix did not work. The problem is still there.' };
    case 'failed':
      return { tone: 'bad', text: 'This could not be finished: the investigation or the action failed.' };
    case 'rejected':
      return { tone: 'idle', text: 'Nothing was run, because the fix was rejected.' };
    case 'no_incident':
      return { tone: 'idle', text: 'Nothing needed fixing.' };
    default:
      return { tone: 'idle', text: 'Nothing has been run yet.' };
  }
}
