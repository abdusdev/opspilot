import type { Metadata } from 'next';
import { RequireAuth } from '@/components/require-auth';

export const metadata: Metadata = { title: 'Your orders' };

export default function OrdersPage() {
  return (
    <main className="page">
      <h1>Your orders</h1>
      <RequireAuth>
        <p className="lead">Order history is not open yet.</p>
      </RequireAuth>
    </main>
  );
}
