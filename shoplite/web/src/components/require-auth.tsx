'use client';

import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect } from 'react';
import { signInHref } from '@/lib/return-to';
import { useAuth } from './auth-provider';
import { LoadError } from './load-error';
import { Loading } from './loading';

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
    return <LoadError title="We could not check your sign-in" message={auth.message} onRetry={auth.refresh} />;
  }

  return <Loading>Checking your sign-in</Loading>;
}
