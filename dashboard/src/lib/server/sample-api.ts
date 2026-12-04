import { sampleStore, type Outcome, type SampleStore } from '../sample/store';
import type { IncidentDetail, IncidentRecord } from '../types';
import type { ApiRoute } from './routes';
import type { User } from './session';

const record = ({ timeline, ...rest }: IncidentDetail): IncidentRecord => rest;

function answer(outcome: Outcome, id: number): Response {
  return outcome.ok
    ? Response.json({ incident_id: id }, { status: 202 })
    : Response.json({ message: outcome.message }, { status: outcome.status });
}

/** Answers as the OpsPilot API would, from the sample incidents. */
export async function sampleApi(
  route: ApiRoute,
  user: User,
  store: SampleStore = sampleStore(),
): Promise<Response> {
  switch (route.name) {
    case 'list':
      // The list has everything but the timeline.
      return Response.json(store.list().map(record));
    case 'detail': {
      const incident = store.find(route.id);
      return incident ? Response.json(incident) : Response.json({ message: 'No such incident.' }, { status: 404 });
    }
    case 'approve':
      return answer(store.approve(route.id, user.email), route.id);
    default:
      return Response.json({ message: 'This is not available with sample data yet.' }, { status: 501 });
  }
}
