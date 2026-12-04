'use client';

import { LoadError } from '@/components/states';

/** Shown if a page itself breaks. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1>This page stopped working</h1>
      <LoadError message="Something unexpected happened in the dashboard. Your incidents are not affected." onRetry={reset} />
    </>
  );
}
