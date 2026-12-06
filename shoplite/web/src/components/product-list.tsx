'use client';

import { useApi } from '@/hooks/use-api';
import type { Product } from '@/lib/types';
import { ProductCard } from './product-card';
import styles from './product-list.module.css';
import { StatusMessage } from './status-message';

export function ProductList() {
  const products = useApi<Product[]>('/products');
  const retry = (
    <button type="button" className="button" onClick={products.reload}>
      Try again
    </button>
  );

  if (products.status === 'loading') {
    return (
      <>
        <p role="status" className="visually-hidden">
          Loading products
        </p>
        <ul className={styles.grid} aria-hidden="true">
          {Array.from({ length: 8 }, (_, index) => (
            <li key={index} className={styles.placeholder}>
              <div />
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
      <StatusMessage title="The products did not load" action={retry} isError>
        {products.error.message}
      </StatusMessage>
    );
  }

  if (products.data.length === 0) {
    return (
      <StatusMessage title="The shelves are empty" action={retry}>
        There is nothing for sale yet. Check again in a moment.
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
