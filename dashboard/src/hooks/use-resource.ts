'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';

export interface Resource<T> {
  /** The latest answer. It stays while a newer one is fetched. */
  data: T | null;
  /** Why the latest fetch failed, or null. */
  error: ApiError | null;
  reload: () => void;
}

/**
 * Fetches with `load`, which must keep its identity between renders (use useCallback).
 * With `refreshAfter`, which must too, it fetches again that long after each answer, until it
 * returns null. A session that has ended leads back to sign-in.
 */
export function useResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  refreshAfter?: (data: T) => number | null,
): Resource<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Timed from the answer, not the request, so a slow API is never asked again before it replies.
    const again = (delay: number | null | undefined) => {
      if (delay) timer = setTimeout(reload, delay);
    };

    load(controller.signal).then(
      (answer) => {
        if (controller.signal.aborted) return;
        setData(() => answer);
        setError(null);
        again(refreshAfter?.(answer));
      },
      (failure: unknown) => {
        if (controller.signal.aborted) return;
        if (failure instanceof ApiError && failure.status === 401) {
          const here = `${window.location.pathname}${window.location.search}`;
          window.location.assign(`/signin?${new URLSearchParams({ returnTo: here })}`);
          return;
        }
        setError(failure instanceof ApiError ? failure : new ApiError('Something went wrong. Try again.', 0));
        // Keep trying while there is something on screen to bring up to date.
        again(refreshAfter ? 5000 : null);
      },
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [load, refreshAfter, reload, attempt]);

  return { data, error, reload };
}
