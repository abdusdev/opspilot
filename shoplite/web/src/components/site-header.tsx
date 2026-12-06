import Link from 'next/link';
import styles from './site-header.module.css';

export function SiteHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand}>
          ShopLite
        </Link>
      </div>
    </header>
  );
}
