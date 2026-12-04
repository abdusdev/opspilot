'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isCurrent, NAV_LINKS } from '@/lib/navigation';
import type { User } from '@/lib/server/session';
import styles from './site-header.module.css';

export function SiteHeader({ user }: { user: User | null }) {
  const pathname = usePathname();
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand}>
          {/* The diamond is the decision gate: nothing changes until a person approves. */}
          <span className={styles.mark} aria-hidden="true" />
          OpsPilot
        </Link>
        {user && (
          <>
            <nav aria-label="Main">
              <ul className={styles.links}>
                {NAV_LINKS.map(({ href, label }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className={styles.link}
                      aria-current={isCurrent(pathname, href) ? 'page' : undefined}
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <form className={styles.account} action="/auth/logout" method="post">
              <span className={styles.email}>{user.email}</span>
              <button type="submit" className={styles.signOut}>
                Sign out
              </button>
            </form>
          </>
        )}
      </div>
    </header>
  );
}
