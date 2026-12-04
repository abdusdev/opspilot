// @vitest-environment jsdom
import '@/test/dom';
import { act, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Timeline } from './timeline';

/** Stands in for the browser's EventSource so a test can drop and restore the connection. */
class FakeSource {
  static CLOSED = 2;
  static opened: FakeSource[] = [];
  readyState = 0;
  closed = false;
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onerror?: () => void;

  constructor(readonly url: string) {
    FakeSource.opened.push(this);
  }
  close() {
    this.closed = true;
  }
}

const step = (step_id: number) => ({ step_id, agent: 'investigator', message: `Step ${step_id}` });
const send = (source: FakeSource, id: number) => act(() => source.onmessage!({ data: JSON.stringify(step(id)) }));
const shown = () => within(screen.getByRole('log')).getAllByRole('listitem').map((item) => item.textContent);

describe('the live timeline', () => {
  afterEach(() => {
    FakeSource.opened = [];
    vi.useRealTimers();
  });

  it('shows a lost connection, reconnects, and never repeats a step', () => {
    vi.useFakeTimers();
    vi.stubGlobal('EventSource', FakeSource);
    render(<Timeline id={12} saved={[step(1)]} open />);
    const first = FakeSource.opened[0];
    expect(first.url).toBe('/api/incidents/12/stream');
    act(() => first.onopen!());
    send(first, 1);
    send(first, 2);
    expect(screen.getByRole('status').textContent).toBe('Updating live');

    first.readyState = FakeSource.CLOSED;
    act(() => first.onerror!());
    expect(screen.getByRole('status').textContent).toBe('Connection lost. Reconnecting…');

    act(() => vi.advanceTimersByTime(1000));
    const second = FakeSource.opened[1];
    act(() => second.onopen!());
    for (const id of [1, 2, 3]) send(second, id);
    expect(shown()).toEqual(['InvestigatorStep 1', 'InvestigatorStep 2', 'InvestigatorStep 3']);
    expect(screen.getByRole('status').textContent).toBe('Updating live');
  });

  it('does not listen once the incident is finished', () => {
    vi.stubGlobal('EventSource', FakeSource);
    render(<Timeline id={10} saved={[step(1)]} open={false} />);
    expect(FakeSource.opened).toHaveLength(0);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
