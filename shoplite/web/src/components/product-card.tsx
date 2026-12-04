import Image from 'next/image';
import { formatPrice } from '@/lib/format';
import type { Product } from '@/lib/types';
import { AddToCart } from './add-to-cart';
import styles from './product-card.module.css';

export function ProductCard({ product }: { product: Product }) {
  return (
    <li className={styles.product}>
      <div className={`pegboard ${styles.board}`}>
        {/* The name below describes the picture. */}
        <Image src={product.imageUrl} alt="" width={640} height={640} unoptimized />
        <p className={styles.price}>{formatPrice(product.priceCents)}</p>
      </div>
      <h2 className={styles.name}>{product.name}</h2>
      <p className={styles.description}>{product.description}</p>
      <AddToCart product={product} />
    </li>
  );
}
