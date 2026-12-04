'use client';

import { useApi } from '@/hooks/use-api';
import type { Product } from '@/lib/types';
import { LoadError } from './load-error';
import { ProductCard } from './product-card';
import styles from './product-list.module.css';
import { StatusMessage } from './status-message';

export function ProductList() {
  const products = useApi<Product[]>('/products');
  if (products.status === 'loading') {
    return (
      <>
        <p role="status" className="visually-hidden">
          Loading products
        </p>
        <ul className={styles.grid} aria-hidden="true">
          {Array.from({ length: 8 }, (_, index) => (
            <li key={index} className={styles.placeholder}>
              <div className="pegboard" />
              <span />
              <span />
            </li>
          ))}
        </ul>
      </>
    );
  }

  if (products.status === 'error') {
    return (
      <LoadError title="The products did not load" message={products.error.message} onRetry={products.reload} />
    );
  }

  if (products.data.length === 0) {
    return (
      <StatusMessage
        title="The shelves are empty"
        action={
          <button type="button" className="button" onClick={products.reload}>
            Check again
          </button>
        }
      >
        There is nothing for sale yet.
      </StatusMessage>
    );
  }

  return (
    <ul className={styles.grid}>
      {products.data.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </ul>
  );
}
