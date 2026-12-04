'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';

export type Loaded<T> =
  | { status: 'loading' }
  | { status: 'error'; error: ApiError }
  | { status: 'ready'; data: T };

/** Loads one API path, and again when `reload` is called. */
export function useApi<T>(path: string): Loaded<T> & { reload: () => void } {
  const [attempt, setAttempt] = useState(0);
  const key = `${attempt} ${path}`;
  const [result, setResult] = useState<{ key: string; value: Loaded<T> } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    api<T>(path, { signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ key, value: { status: 'ready', data } });
      },
      (error: ApiError) => {
        if (!controller.signal.aborted) setResult({ key, value: { status: 'error', error } });
      },
    );
    return () => controller.abort();
  }, [path, key]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  // A result for an earlier path or attempt is not shown as the current one.
  const value: Loaded<T> = result?.key === key ? result.value : { status: 'loading' };
  return { ...value, reload };
}
