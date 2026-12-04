'use client';

import Link from 'next/link';
import { usePrivateApi } from '@/hooks/use-private-api';
import { formatDate } from '@/lib/format';
import type { Order } from '@/lib/types';
import styles from './invoice-view.module.css';
import { OrderItems } from './order-items';
import { StatusMessage } from './status-message';

/** The address of the PDF. A plain link, so the browser downloads it. */
export function invoiceDownloadHref(orderId: number): string {
  return `/api/orders/${orderId}/invoice`;
}

export function InvoiceView({ id }: { id: string }) {
  const order = usePrivateApi<Order>(`/orders/${encodeURIComponent(id)}`);

  if (order.status === 'loading') {
    return (
      <>
        <h1>Invoice</h1>
        <p role="status" className="loading">
          Loading your invoice
        </p>
      </>
    );
  }

  if (order.status === 'error') {
    const missing = order.error.status === 404;
    return (
      <>
        <h1>Invoice</h1>
        <StatusMessage
          title={missing ? 'Order not found' : 'Your invoice did not load'}
          isError={!missing}
          action={
            missing ? (
              <Link href="/orders" className="button button-quiet">
                All orders
              </Link>
            ) : (
              <button type="button" className="button" onClick={order.reload}>
                Try again
              </button>
            )
          }
        >
          {order.error.message}
        </StatusMessage>
      </>
    );
  }

  const { data } = order;
  const back = (
    <Link href={`/orders/${data.id}`} className="button button-quiet">
      Back to the order
    </Link>
  );

  if (data.status !== 'paid') {
    return (
      <>
        <h1>Invoice</h1>
        <StatusMessage title="No invoice for this order" action={back}>
          An invoice is available once an order is paid.
        </StatusMessage>
      </>
    );
  }

  return (
    <>
      <div className={styles.sheet}>
        <p className={styles.shop}>ShopLite</p>
        <h1>Invoice for order #{data.id}</h1>
        <p className={styles.date}>{formatDate(data.createdAt)}</p>
        <OrderItems items={data.items} totalCents={data.totalCents} />
        <p className={styles.note}>Payment was simulated. No money changed hands, and this is not a tax invoice.</p>
      </div>
      <div className={styles.actions}>
        <a className="button" href={invoiceDownloadHref(data.id)} download>
          Download PDF
        </a>
        {back}
      </div>
    </>
  );
}
