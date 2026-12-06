'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useApi } from '@/hooks/use-api';
import { useCart } from '@/hooks/use-cart';
import { api, ApiError } from '@/lib/api';
import { cartLines } from '@/lib/cart';
import { checkoutKey, forgetCheckoutKey, keepsKey, orderIn } from '@/lib/checkout';
import { formatPrice } from '@/lib/format';
import type { Order, OrderItem, Product } from '@/lib/types';
import { useAuth } from './auth-provider';
import styles from './checkout-view.module.css';
import { Notice } from './notice';
import { OrderItems } from './order-items';
import { StatusMessage } from './status-message';

type Purchase =
  | { status: 'reviewing' }
  | { status: 'placing' }
  | { status: 'placed'; order: Order }
  | { status: 'failed'; message: string; order?: Order };

export function CheckoutView() {
  const auth = useAuth();
  const cart = useCart();
  const products = useApi<Product[]>('/products');
  const [purchase, setPurchase] = useState<Purchase>({ status: 'reviewing' });
  // Set at once, so a second click is ignored even before the button is redrawn as disabled.
  const sending = useRef(false);

  async function placeOrder(items: OrderItem[]) {
    if (sending.current) return;
    sending.current = true;
    setPurchase({ status: 'placing' });

    const wanted = items.map(({ productId, quantity }) => ({ productId, quantity }));
    try {
      const order = await api<Order>('/checkout', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': checkoutKey(wanted, window.sessionStorage),
        },
        body: JSON.stringify({ items: wanted }),
      });
      forgetCheckoutKey(window.sessionStorage);
      setPurchase({ status: 'placed', order });
      cart.clear();
    } catch (error) {
      const { status, message, body } = error as ApiError;
      if (status === 401) {
        // The session ran out. This sends the shopper to sign in and back here.
        auth.refresh();
        return;
      }
      if (!keepsKey(status, body)) forgetCheckoutKey(window.sessionStorage);
      setPurchase({ status: 'failed', message, order: orderIn(body) });
    } finally {
      sending.current = false;
    }
  }

  if (purchase.status === 'placed') {
    const { order } = purchase;
    return (
      <section aria-labelledby="confirmation-title" className={styles.section}>
        <h2 id="confirmation-title">Order #{order.id} confirmed</h2>
        <Notice tone="success">
          <p>
            Your payment of {formatPrice(order.totalCents)} went through. It was simulated, so nothing was
            charged.
          </p>
        </Notice>
        <OrderItems items={order.items} totalCents={order.totalCents} />
        <div className={styles.actions}>
          <Link href={`/orders/${order.id}`} className="button">
            View order
          </Link>
          <Link href="/" className="button button-quiet">
            Keep shopping
          </Link>
        </div>
      </section>
    );
  }

  if (!cart.ready || products.status === 'loading') {
    return (
      <p role="status" className="loading">
        Loading your order
      </p>
    );
  }

  if (products.status === 'error') {
    return (
      <StatusMessage
        title="Your order did not load"
        isError
        action={
          <button type="button" className="button" onClick={products.reload}>
            Try again
          </button>
        }
      >
        {products.error.message}
      </StatusMessage>
    );
  }

  const { lines, totalCents } = cartLines(cart.items, products.data);
  if (lines.length === 0) {
    return (
      <StatusMessage
        title="There is nothing to check out"
        action={
          <Link href="/" className="button">
            Browse products
          </Link>
        }
      >
        Add something to your cart first.
      </StatusMessage>
    );
  }

  const items = lines.map(({ product, quantity }) => ({
    productId: product.id,
    name: product.name,
    unitPriceCents: product.priceCents,
    quantity,
  }));
  const placing = purchase.status === 'placing';

  return (
    <section aria-labelledby="review-title" className={styles.section}>
      <h2 id="review-title">Check your order</h2>
      {purchase.status === 'failed' && (
        <Notice tone="error">
          <p>
            <strong>{purchase.message}</strong>
          </p>
          <p>
            {purchase.order && (
              <>
                <Link href={`/orders/${purchase.order.id}`}>Order #{purchase.order.id}</Link> was saved as not
                paid.{' '}
              </>
            )}
            Your cart is unchanged.
          </p>
        </Notice>
      )}
      <OrderItems items={items} totalCents={totalCents} />
      <p className={styles.note}>Payment is simulated. No card is asked for and nothing is charged.</p>
      <div className={styles.actions}>
        <button type="button" className="button" onClick={() => placeOrder(items)} disabled={placing}>
          {placing ? 'Placing your order…' : `Place order and pay ${formatPrice(totalCents)}`}
        </button>
        <Link href="/cart" className="button button-quiet">
          Edit cart
        </Link>
      </div>
      <p role="status" className="visually-hidden">
        {placing ? 'Placing your order' : ''}
      </p>
    </section>
  );
}
