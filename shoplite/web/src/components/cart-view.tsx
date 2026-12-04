'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { useApi } from '@/hooks/use-api';
import { useCart } from '@/hooks/use-cart';
import { CartLine, cartLines, MAX_QUANTITY } from '@/lib/cart';
import { formatPrice } from '@/lib/format';
import type { Product } from '@/lib/types';
import styles from './cart-view.module.css';
import { LoadError } from './load-error';
import { Loading } from './loading';
import { StatusMessage } from './status-message';

function CartLineRow({ line, onRemoved }: { line: CartLine; onRemoved: (name: string) => void }) {
  const { setQuantity, remove } = useCart();
  const { product, quantity } = line;
  const atMinimum = quantity <= 1;
  const atMaximum = quantity >= MAX_QUANTITY;

  return (
    <li className={styles.line}>
      <div className={`pegboard ${styles.picture}`}>
        <Image src={product.imageUrl} alt="" width={640} height={640} unoptimized />
      </div>
      <div className={styles.details}>
        <h2>{product.name}</h2>
        <p>{formatPrice(product.priceCents)} each</p>
        <div className={styles.controls}>
          <div className={styles.stepper} role="group" aria-label={`Quantity of ${product.name}`}>
            {/* aria-disabled, not disabled, so keyboard focus is not lost at the limit. */}
            <button
              type="button"
              onClick={() => setQuantity(product.id, quantity - 1)}
              aria-disabled={atMinimum}
              aria-label="One fewer"
            >
              −
            </button>
            <output aria-live="polite">{quantity}</output>
            <button
              type="button"
              onClick={() => setQuantity(product.id, quantity + 1)}
              aria-disabled={atMaximum}
              aria-label="One more"
            >
              +
            </button>
          </div>
          <button
            type="button"
            className={styles.remove}
            onClick={() => {
              remove(product.id);
              onRemoved(product.name);
            }}
          >
            Remove<span className="visually-hidden"> {product.name}</span>
          </button>
        </div>
      </div>
      <p className={styles.lineTotal}>{formatPrice(line.totalCents)}</p>
    </li>
  );
}

export function CartView() {
  const [announcement, setAnnouncement] = useState('');

  // The button that was pressed is gone, so focus moves to the page heading rather than nowhere.
  function removed(name: string) {
    setAnnouncement(`Removed ${name} from your cart.`);
    document.querySelector<HTMLElement>('main h1')?.focus();
  }

  return (
    <>
      <p role="status" className="visually-hidden">
        {announcement}
      </p>
      <CartContents onRemoved={removed} />
    </>
  );
}

function CartContents({ onRemoved }: { onRemoved: (name: string) => void }) {
  const cart = useCart();
  const products = useApi<Product[]>('/products');

  if (!cart.ready || products.status === 'loading') return <Loading>Loading your cart</Loading>;

  if (products.status === 'error') {
    return (
      <LoadError
        title="Your cart did not load"
        message={`${products.error.message} The items are still saved in this browser.`}
        onRetry={products.reload}
      />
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
          <CartLineRow key={line.product.id} line={line} onRemoved={onRemoved} />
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
