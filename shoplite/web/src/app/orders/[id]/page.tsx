import type { Metadata } from 'next';
import { OrderDetail } from '@/components/order-detail';
import { RequireAuth } from '@/components/require-auth';

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: /^\d+$/.test(id) ? `Order #${id}` : 'Order' };
}

export default async function OrderPage({ params }: Props) {
  const { id } = await params;
  return (
    <main className="page">
      <RequireAuth>
        <OrderDetail id={id} />
      </RequireAuth>
    </main>
  );
}
