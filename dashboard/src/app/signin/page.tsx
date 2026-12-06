import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { safeReturnTo } from '@/lib/return-to';
import { sessionUser } from '@/lib/server/session-user';
import styles from './page.module.css';

export const metadata: Metadata = { title: 'Sign in' };

const PROBLEMS: Record<string, string> = {
  not_configured: 'Sign-in is not set up yet. The dashboard README lists the settings it needs.',
  not_allowed: 'That Google account is not on the team’s list.',
  cancelled: 'Sign-in was cancelled.',
  expired: 'That sign-in took too long. Try again.',
  failed: 'Google sign-in did not work. Try again.',
};

type Props = { searchParams: Promise<{ error?: string; returnTo?: string }> };

export default async function SignInPage({ searchParams }: Props) {
  const { error, returnTo } = await searchParams;
  const target = safeReturnTo(returnTo);
  if (await sessionUser(await cookies())) redirect(target);

  return (
    <div className={styles.panel}>
      <h1>Sign in</h1>
      <p>Only people on the team’s list can see incidents and approve fixes.</p>
      {error && Object.hasOwn(PROBLEMS, error) && (
        <p className={styles.problem} role="alert">
          {PROBLEMS[error]}
        </p>
      )}
      {/* A plain link: a Next.js Link would start signing in before it is clicked. */}
      <a className="button" href={`/auth/google?${new URLSearchParams({ returnTo: target })}`}>
        Continue with Google
      </a>
    </div>
  );
}
