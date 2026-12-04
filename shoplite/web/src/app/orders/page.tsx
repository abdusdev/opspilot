import type { Metadata } from 'next';
import { OrderList } from '@/components/order-list';
import { RequireAuth } from '@/components/require-auth';

export const metadata: Metadata = { title: 'Your orders' };

export default function OrdersPage() {
  return (
    <main className="page">
      <h1>Your orders</h1>
      <RequireAuth>
        <OrderList />
      </RequireAuth>
    </main>
  );
}
