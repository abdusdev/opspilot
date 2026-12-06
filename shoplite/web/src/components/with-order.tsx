'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { usePrivateApi } from '@/hooks/use-private-api';
import type { Order } from '@/lib/types';
import { LoadError } from './load-error';
import { Loading } from './loading';
import { StatusMessage } from './status-message';

interface Props {
  id: string;
  /** The heading shown until the order has arrived. */
  heading: string;
  children: (order: Order, reload: () => void) => ReactNode;
}

/** Loads one order, and handles waiting, failure and "no such order" for the pages that show it. */
export function WithOrder({ id, heading, children }: Props) {
  const order = usePrivateApi<Order>(`/orders/${encodeURIComponent(id)}`);
  if (order.status === 'ready') return children(order.data, order.reload);

  return (
    <>
      <h1>{heading}</h1>
      {order.status === 'loading' ? (
        <Loading>Loading your order</Loading>
      ) : order.error.status === 404 ? (
        <StatusMessage
          title="Order not found"
          action={
            <Link href="/orders" className="button button-quiet">
              All orders
            </Link>
          }
        >
          {order.error.message}
        </StatusMessage>
      ) : (
        <LoadError title="Your order did not load" message={order.error.message} onRetry={order.reload} />
      )}
    </>
  );
}
