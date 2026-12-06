'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signInHref } from '@/lib/return-to';
import { useAuth } from './auth-provider';
import styles from './site-header.module.css';

export function SiteHeader() {
  const auth = useAuth();
  const pathname = usePathname();

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand}>
          ShopLite
        </Link>
        <nav className={styles.nav} aria-label="Main">
          {auth.status === 'signed-in' && (
            <>
              <Link href="/orders" className={styles.link} aria-current={pathname.startsWith('/orders') ? 'page' : undefined}>
                Orders
              </Link>
              <span className={styles.who} title={auth.user.email}>
                {auth.user.name}
              </span>
              <button type="button" className={styles.link} onClick={auth.signOut}>
                Sign out
              </button>
            </>
          )}
          {auth.status === 'signed-out' && pathname !== '/signin' && (
            <Link href={signInHref(pathname)} className={styles.link}>
              Sign in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
