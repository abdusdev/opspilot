import type { Metadata } from 'next';
import { SignInPanel } from '@/components/sign-in-panel';
import { safeReturnTo } from '@/lib/return-to';

export const metadata: Metadata = { title: 'Sign in' };

interface Props {
  searchParams: Promise<{ returnTo?: string | string[]; error?: string | string[] }>;
}

export default async function SignInPage({ searchParams }: Props) {
  const { returnTo, error } = await searchParams;
  return (
    <main className="page">
      <h1>Sign in</h1>
      <p className="lead">
        Use your Google account to check out and to see your orders. The first sign-in creates your ShopLite
        account.
      </p>
      <SignInPanel returnTo={safeReturnTo(returnTo)} problem={typeof error === 'string' ? error : undefined} />
    </main>
  );
}
