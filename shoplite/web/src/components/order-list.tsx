'use client';

import Link from 'next/link';
import { usePrivateApi } from '@/hooks/use-private-api';
import { formatDate, formatPrice } from '@/lib/format';
import type { Order } from '@/lib/types';
import styles from './order-list.module.css';
import { StatusBadge } from './status-badge';
import { StatusMessage } from './status-message';

export function OrderList() {
  const orders = usePrivateApi<Order[]>('/orders');

  if (orders.status === 'loading') {
    return (
      <p role="status" className="loading">
        Loading your orders
      </p>
    );
  }

  if (orders.status === 'error') {
    return (
      <StatusMessage
        title="Your orders did not load"
        isError
        action={
          <button type="button" className="button" onClick={orders.reload}>
            Try again
          </button>
        }
      >
        {orders.error.message}
      </StatusMessage>
    );
  }

  if (orders.data.length === 0) {
    return (
      <StatusMessage
        title="No orders yet"
        action={
          <Link href="/" className="button">
            Browse products
          </Link>
        }
      >
        Your orders will be listed here after you check out.
      </StatusMessage>
    );
  }

  return (
    <ul className={styles.list}>
      {orders.data.map((order) => (
        <li key={order.id}>
          <Link href={`/orders/${order.id}`} className={styles.order}>
            <span className={styles.number}>Order #{order.id}</span>
            <span className={styles.date}>{formatDate(order.createdAt)}</span>
            <span className={styles.status}>
              <StatusBadge status={order.status} />
            </span>
            <span className={styles.total}>{formatPrice(order.totalCents)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
