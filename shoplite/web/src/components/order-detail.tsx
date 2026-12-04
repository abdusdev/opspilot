'use client';

import Link from 'next/link';
import { usePrivateApi } from '@/hooks/use-private-api';
import { formatDate } from '@/lib/format';
import type { Order } from '@/lib/types';
import styles from './order-detail.module.css';
import { invoiceDownloadHref } from './invoice-view';
import { Notice } from './notice';
import { OrderItems } from './order-items';
import { StatusBadge } from './status-badge';
import { StatusMessage } from './status-message';

export function OrderDetail({ id }: { id: string }) {
  const order = usePrivateApi<Order>(`/orders/${encodeURIComponent(id)}`);
  const back = (
    <Link href="/orders" className="button button-quiet">
      All orders
    </Link>
  );

  if (order.status === 'loading') {
    return (
      <>
        <h1>Order</h1>
        <p role="status" className="loading">
          Loading your order
        </p>
      </>
    );
  }

  if (order.status === 'error') {
    const missing = order.error.status === 404;
    return (
      <>
        <h1>Order</h1>
        <StatusMessage
          title={missing ? 'Order not found' : 'Your order did not load'}
          isError={!missing}
          action={
            missing ? (
              back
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
  return (
    <>
      <h1>Order #{data.id}</h1>
      <p className={styles.meta}>
        <StatusBadge status={data.status} />
        <span>Placed {formatDate(data.createdAt)}</span>
      </p>
      {data.status === 'payment_failed' && (
        <Notice tone="error">
          <p>{data.failureReason ?? 'The payment did not go through.'} Nothing will be sent.</p>
        </Notice>
      )}
      {data.status === 'pending' && (
        <Notice tone="warning">
          <p>This order is still waiting for its payment result.</p>
          <p>
            <button type="button" className="button button-quiet" onClick={order.reload}>
              Check again
            </button>
          </p>
        </Notice>
      )}
      <OrderItems items={data.items} totalCents={data.totalCents} />
      <div className={styles.actions}>
        {data.status === 'paid' && (
          <>
            <Link href={`/orders/${data.id}/invoice`} className="button">
              View invoice
            </Link>
            <a className="button button-quiet" href={invoiceDownloadHref(data.id)} download>
              Download PDF
            </a>
          </>
        )}
        {back}
      </div>
    </>
  );
}
