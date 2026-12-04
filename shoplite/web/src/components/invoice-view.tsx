'use client';

import Link from 'next/link';
import { formatDate } from '@/lib/format';
import type { Order } from '@/lib/types';
import styles from './invoice-view.module.css';
import { OrderItems } from './order-items';
import { StatusMessage } from './status-message';
import { WithOrder } from './with-order';

/** The address of the PDF. A plain link, so the browser downloads it. */
export function invoiceDownloadHref(orderId: number): string {
  return `/api/orders/${orderId}/invoice`;
}

export function InvoiceView({ id }: { id: string }) {
  return (
    <WithOrder id={id} heading="Invoice">
      {(order) => <Invoice order={order} />}
    </WithOrder>
  );
}

function Invoice({ order: data }: { order: Order }) {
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
      <div className="actions">
        <a className="button" href={invoiceDownloadHref(data.id)} download>
          Download PDF
        </a>
        {back}
      </div>
    </>
  );
}
