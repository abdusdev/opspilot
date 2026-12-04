'use client';

import { useEffect, useState } from 'react';
import { incidentStreamUrl } from '@/lib/api';
import { mergeSteps, parseStep } from '@/lib/steps';
import type { Step } from '@/lib/types';

export type Connection = 'connecting' | 'live' | 'lost';

const FIRST_RETRY_MS = 1000;
const LAST_RETRY_MS = 15_000;

/** Listens to `GET /api/incidents/:id/stream` while `open` is true, reconnecting as needed. */
export function useStepStream(id: number, open: boolean): { steps: Step[]; connection: Connection } {
  const [steps, setSteps] = useState<Step[]>([]);
  const [connection, setConnection] = useState<Connection>('connecting');

  useEffect(() => {
    if (!open) return;
    let source: EventSource;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let delay = FIRST_RETRY_MS;

    const connect = () => {
      source = new EventSource(incidentStreamUrl(id));
      source.onopen = () => {
        delay = FIRST_RETRY_MS;
        setConnection('live');
      };
      source.onmessage = (event) => {
        const step = parseStep(event.data);
        if (step) setSteps((seen) => mergeSteps(seen, [step]));
      };
      source.onerror = () => {
        setConnection('lost');
        // The browser retries a dropped stream by itself, but gives up after an error answer.
        if (source.readyState !== EventSource.CLOSED) return;
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, LAST_RETRY_MS);
      };
    };

    connect();
    return () => {
      clearTimeout(retry);
      source.close();
    };
  }, [id, open]);

  return { steps, connection };
}
