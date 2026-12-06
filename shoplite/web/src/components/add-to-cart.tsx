'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useCart } from '@/hooks/use-cart';
import { MAX_QUANTITY, quantityOf } from '@/lib/cart';
import type { Product } from '@/lib/types';
import styles from './add-to-cart.module.css';

export function AddToCart({ product }: { product: Product }) {
  const cart = useCart();
  const quantity = quantityOf(cart.items, product.id);
  const [announcement, setAnnouncement] = useState('');

  function add() {
    cart.add(product.id);
    setAnnouncement(`Added ${product.name} to your cart. You have ${quantity + 1}.`);
  }

  return (
    <div className={styles.wrap}>
      <button
        type="button"
        className="button"
        onClick={add}
        disabled={!cart.ready || quantity >= MAX_QUANTITY}
        aria-label={`Add ${product.name} to cart`}
      >
        Add to cart
      </button>
      {quantity > 0 && (
        <p className={styles.inCart}>
          <Link href="/cart">{quantity} in your cart</Link>
        </p>
      )}
      <p role="status" className="visually-hidden">
        {announcement}
      </p>
    </div>
  );
}
