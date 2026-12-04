'use client';

import Link from 'next/link';
import { formatDate } from '@/lib/format';
import type { Order } from '@/lib/types';
import styles from './order-detail.module.css';
import { invoiceDownloadHref } from './invoice-view';
import { Notice } from './notice';
import { OrderItems } from './order-items';
import { StatusBadge } from './status-badge';
import { WithOrder } from './with-order';

export function OrderDetail({ id }: { id: string }) {
  return (
    <WithOrder id={id} heading="Order">
      {(order, reload) => <Details order={order} reload={reload} />}
    </WithOrder>
  );
}

function Details({ order: data, reload }: { order: Order; reload: () => void }) {
  const back = (
    <Link href="/orders" className="button button-quiet">
      All orders
    </Link>
  );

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
            <button type="button" className="button button-quiet" onClick={reload}>
              Check again
            </button>
          </p>
        </Notice>
      )}
      <OrderItems items={data.items} totalCents={data.totalCents} />
      <div className="actions">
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
