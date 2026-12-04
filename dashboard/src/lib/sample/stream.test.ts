import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseStep } from '../steps';
import { createSampleStore, STEP_MS } from './store';
import { sampleStream } from './stream';

/** Reads the stream while time passes, until it has sent this many steps, then hangs up. */
async function read(response: Response, count: number): Promise<number[]> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let text = '';
  const ids = () =>
    text
      .split('\n')
      .filter((line) => line.startsWith('data: '))
      .map((line) => parseStep(line.slice(6))!.step_id);

  const reading = (async () => {
    while (ids().length < count) text += decoder.decode((await reader.read()).value);
  })();
  await vi.advanceTimersByTimeAsync(STEP_MS * 4);
  await reading;
  await reader.cancel();
  return ids();
}

describe('the sample stream', () => {
  afterEach(() => vi.useRealTimers());
  const request = (headers = {}) => new Request('http://dashboard.test', { headers });

  it('sends the saved steps, then new ones as the investigation goes on', async () => {
    vi.useFakeTimers();
    const store = createSampleStore();
    const response = sampleStream(request(), 13, store);
    expect(response.headers.get('content-type')).toBe('text/event-stream');
    expect(await read(response, 6)).toEqual([1, 2, 3, 4, 5, 6]);
    await vi.advanceTimersByTimeAsync(STEP_MS);
    expect(store.find(13)?.status).toBe('awaiting_approval');
  });

  it('carries on after the last step a reconnecting browser saw', async () => {
    vi.useFakeTimers();
    expect(await read(sampleStream(request({ 'last-event-id': '2' }), 12, createSampleStore()), 3)).toEqual([3, 4, 5]);
  });

  it('answers 404 for an incident that does not exist', () => {
    expect(sampleStream(request(), 999, createSampleStore()).status).toBe(404);
  });
});
