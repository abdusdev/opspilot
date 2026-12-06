import Link from 'next/link';
import { StatusMessage } from '@/components/status-message';

export default function NotFound() {
  return (
    <main className="page">
      <h1>Page not found</h1>
      <StatusMessage
        title="There is nothing at this address"
        action={
          <Link href="/" className="button">
            Browse products
          </Link>
        }
      >
        The link may be old, or the address may have a typing mistake.
      </StatusMessage>
    </main>
  );
}
