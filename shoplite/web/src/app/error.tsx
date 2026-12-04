'use client';

import { LoadError } from '@/components/load-error';

/** Catches a page that crashed while being drawn. */
export default function PageError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="page">
      <h1>Something went wrong</h1>
      <LoadError title="This page could not be shown" message="Your cart and orders are safe." onRetry={reset} />
    </main>
  );
}
