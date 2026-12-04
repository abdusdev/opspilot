'use client';

import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect } from 'react';
import { signInHref } from '@/lib/return-to';
import { useAuth } from './auth-provider';
import { StatusMessage } from './status-message';

/** Shows its contents to signed-in users. Everyone else is sent to sign in, then back here. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (auth.status === 'signed-out') router.replace(signInHref(pathname));
  }, [auth.status, pathname, router]);

  if (auth.status === 'signed-in') return children;

  if (auth.status === 'error') {
    return (
      <StatusMessage
        title="We could not check your sign-in"
        isError
        action={
          <button type="button" className="button" onClick={auth.refresh}>
            Try again
          </button>
        }
      >
        {auth.message}
      </StatusMessage>
    );
  }

  return (
    <p role="status" className="loading">
      Checking your sign-in
    </p>
  );
}
