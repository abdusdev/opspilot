import type { SampleStore } from './store';

const CHECK_MS = 500;
/** A comment line now and then keeps the connection open through proxies. */
const HEARTBEAT_EVERY = 30;

/** The sample version of `GET /api/incidents/:id/stream`: each step as one server-sent event. */
export function sampleStream(request: Request, id: number, store: SampleStore): Response {
  if (!store.find(id)) return Response.json({ message: 'No such incident.' }, { status: 404 });
  store.watch(id);

  const encoder = new TextEncoder();
  // After a reconnect the browser says which step it saw last.
  let seen = Number(request.headers.get('last-event-id')) || 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      let ticks = 0;
      const send = () => {
        for (const step of store.find(id)?.timeline ?? []) {
          if (step.step_id <= seen) continue;
          seen = step.step_id;
          controller.enqueue(encoder.encode(`id: ${step.step_id}\ndata: ${JSON.stringify(step)}\n\n`));
        }
        ticks += 1;
        if (ticks % HEARTBEAT_EVERY === 0) controller.enqueue(encoder.encode(': still here\n\n'));
      };
      controller.enqueue(encoder.encode(': connected\n\n'));
      send();
      timer = setInterval(send, CHECK_MS);
      request.signal.addEventListener('abort', () => {
        clearInterval(timer);
        controller.close();
      });
    },
    cancel() {
      clearInterval(timer);
    },
  });

  return new Response(body, {
    headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store, no-transform' },
  });
}
