import type { Metadata } from 'next';
import { CartView } from '@/components/cart-view';

export const metadata: Metadata = { title: 'Your cart' };

export default function CartPage() {
  return (
    <main className="page">
      <h1 tabIndex={-1}>Your cart</h1>
      <CartView />
    </main>
  );
}
