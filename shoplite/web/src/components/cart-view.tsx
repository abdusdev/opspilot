'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useApi } from '@/hooks/use-api';
import { useCart } from '@/hooks/use-cart';
import { cartLines } from '@/lib/cart';
import { formatPrice } from '@/lib/format';
import type { Product } from '@/lib/types';
import styles from './cart-view.module.css';
import { StatusMessage } from './status-message';

export function CartView() {
  const cart = useCart();
  const products = useApi<Product[]>('/products');

  if (!cart.ready || products.status === 'loading') {
    return (
      <p role="status" className="loading">
        Loading your cart
      </p>
    );
  }

  if (products.status === 'error') {
    return (
      <StatusMessage
        title="Your cart did not load"
        isError
        action={
          <button type="button" className="button" onClick={products.reload}>
            Try again
          </button>
        }
      >
        {products.error.message} The items are still saved in this browser.
      </StatusMessage>
    );
  }

  const { lines, totalCents } = cartLines(cart.items, products.data);

  if (lines.length === 0) {
    return (
      <StatusMessage
        title="Your cart is empty"
        action={
          <Link href="/" className="button">
            Browse products
          </Link>
        }
      >
        Add something and it will wait for you here.
      </StatusMessage>
    );
  }

  return (
    <div className={styles.layout}>
      <ul className={styles.lines}>
        {lines.map((line) => (
          <li key={line.product.id} className={styles.line}>
            <div className={styles.picture}>
              <Image src={line.product.imageUrl} alt="" width={640} height={640} unoptimized />
            </div>
            <div className={styles.details}>
              <h2>{line.product.name}</h2>
              <p>{formatPrice(line.product.priceCents)} each</p>
              <p>Quantity: {line.quantity}</p>
            </div>
            <p className={styles.lineTotal}>{formatPrice(line.totalCents)}</p>
          </li>
        ))}
      </ul>
      <section className={styles.summary} aria-labelledby="summary-title">
        <h2 id="summary-title">Summary</h2>
        <p className={styles.total}>
          <span>Total</span>
          <span>{formatPrice(totalCents)}</span>
        </p>
        <Link href="/checkout" className="button">
          Check out
        </Link>
        <p className={styles.note}>Payment is simulated. Nothing is charged.</p>
      </section>
    </div>
  );
}
