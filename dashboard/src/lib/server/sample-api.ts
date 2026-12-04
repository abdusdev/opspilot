import { cleanQuestion } from '../question';
import { sampleStore, type Outcome, type SampleStore } from '../sample/store';
import { sampleStream } from '../sample/stream';
import type { IncidentDetail, IncidentRecord } from '../types';
import type { ApiRoute } from './routes';
import type { User } from './session';

const record = ({ timeline, ...rest }: IncidentDetail): IncidentRecord => rest;

function answer(outcome: Outcome, id: number): Response {
  return outcome.ok
    ? Response.json({ incident_id: id }, { status: 202 })
    : Response.json({ message: outcome.message }, { status: outcome.status });
}

async function textField(request: Request, name: string): Promise<string> {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const value = body?.[name];
  return typeof value === 'string' ? value : '';
}

/** Answers as the OpsPilot API would, from the sample incidents. */
export async function sampleApi(
  request: Request,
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
    case 'ask': {
      const question = cleanQuestion(await textField(request, 'question'));
      return question
        ? Response.json({ incident_id: store.ask(question) }, { status: 202 })
        : Response.json({ message: 'Type a question.' }, { status: 400 });
    }
    case 'stream':
      return sampleStream(request, route.id, store);
    case 'approve':
      return answer(store.approve(route.id, user.email), route.id);
    case 'reject':
      return answer(store.reject(route.id, user.email, await textField(request, 'reason')), route.id);
  }
}
