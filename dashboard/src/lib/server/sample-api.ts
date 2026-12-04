import { SAMPLE_INCIDENTS } from '../sample/incidents';
import type { ApiRoute } from './routes';

/** Answers as the OpsPilot API would, from the sample incidents. */
export function sampleApi(route: ApiRoute): Response {
  if (route.name === 'list') {
    // The list has everything but the timeline.
    return Response.json(SAMPLE_INCIDENTS.map(({ timeline, ...record }) => record));
  }
  if (route.name !== 'detail') {
    return Response.json({ message: 'This is not available with sample data yet.' }, { status: 501 });
  }
  const incident = SAMPLE_INCIDENTS.find((one) => one.incident_id === route.id);
  return incident ? Response.json(incident) : Response.json({ message: 'No such incident.' }, { status: 404 });
}
