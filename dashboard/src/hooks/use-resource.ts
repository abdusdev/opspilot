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
 * A session that has ended leads back to sign-in.
 */
export function useResource<T>(load: (signal: AbortSignal) => Promise<T>): Resource<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (answer) => {
        if (controller.signal.aborted) return;
        setData(() => answer);
        setError(null);
      },
      (failure: unknown) => {
        if (controller.signal.aborted) return;
        if (failure instanceof ApiError && failure.status === 401) {
          const here = `${window.location.pathname}${window.location.search}`;
          window.location.assign(`/signin?${new URLSearchParams({ returnTo: here })}`);
          return;
        }
        setError(failure instanceof ApiError ? failure : new ApiError('Something went wrong. Try again.', 0));
      },
    );
    return () => controller.abort();
  }, [load, attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  return { data, error, reload };
}
