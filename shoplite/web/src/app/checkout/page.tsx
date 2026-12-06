import type { Metadata } from 'next';
import { CheckoutView } from '@/components/checkout-view';
import { RequireAuth } from '@/components/require-auth';

export const metadata: Metadata = { title: 'Checkout' };

export default function CheckoutPage() {
  return (
    <main className="page">
      <h1>Checkout</h1>
      <RequireAuth>
        <CheckoutView />
      </RequireAuth>
    </main>
  );
}
