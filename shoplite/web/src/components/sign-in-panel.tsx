'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from './auth-provider';
import { Notice } from './notice';

const PROBLEMS: Record<string, string> = {
  not_configured: 'Google sign-in is not set up on this server. The steps are in shoplite/README.md.',
  cancelled: 'You cancelled the sign-in. Try again when you are ready.',
  expired: 'That sign-in attempt expired. Start again.',
  failed: 'Google sign-in did not work. Try again.',
};

export function SignInPanel({ returnTo, problem }: { returnTo: string; problem?: string }) {
  const auth = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (auth.status === 'signed-in') router.replace(returnTo);
  }, [auth.status, returnTo, router]);

  return (
    <>
      {problem && PROBLEMS[problem] && (
        <Notice tone="error">
          <p>{PROBLEMS[problem]}</p>
        </Notice>
      )}
      {/* A full page load, not a client-side link: the gateway redirects to Google. */}
      <a className="button" href={`/api/auth/google?returnTo=${encodeURIComponent(returnTo)}`}>
        Continue with Google
      </a>
    </>
  );
}
