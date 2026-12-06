import type { Metadata } from 'next';
import { InvoiceView } from '@/components/invoice-view';
import { RequireAuth } from '@/components/require-auth';

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: /^\d+$/.test(id) ? `Invoice for order #${id}` : 'Invoice' };
}

export default async function InvoicePage({ params }: Props) {
  const { id } = await params;
  return (
    <main className="page">
      <RequireAuth>
        <InvoiceView id={id} />
      </RequireAuth>
    </main>
  );
}
