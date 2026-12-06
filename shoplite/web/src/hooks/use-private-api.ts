'use client';

import { useEffect } from 'react';
import { useAuth } from '@/components/auth-provider';
import { useApi } from './use-api';

/** useApi for data that needs sign-in. If the session has run out, the shopper is sent to sign in. */
export function usePrivateApi<T>(path: string) {
  const result = useApi<T>(path);
  const { refresh } = useAuth();
  const signedOut = result.status === 'error' && result.error.status === 401;

  useEffect(() => {
    if (signedOut) refresh();
  }, [signedOut, refresh]);

  return result;
}
