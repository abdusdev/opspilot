'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isCurrent, NAV_LINKS } from '@/lib/navigation';
import styles from './site-header.module.css';

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand}>
          {/* The diamond is the decision gate: nothing changes until a person approves. */}
          <span className={styles.mark} aria-hidden="true" />
          OpsPilot
        </Link>
        <nav aria-label="Main">
          <ul className={styles.links}>
            {NAV_LINKS.map(({ href, label }) => (
              <li key={href}>
                <Link href={href} className={styles.link} aria-current={isCurrent(pathname, href) ? 'page' : undefined}>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
