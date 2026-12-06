import type { Metadata } from 'next';
import { RequireAuth } from '@/components/require-auth';

export const metadata: Metadata = { title: 'Checkout' };

export default function CheckoutPage() {
  return (
    <main className="page">
      <h1>Checkout</h1>
      <RequireAuth>
        <p className="lead">Checkout is not open yet.</p>
      </RequireAuth>
    </main>
  );
}
