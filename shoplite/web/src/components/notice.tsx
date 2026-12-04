import type { ReactNode } from 'react';
import styles from './notice.module.css';

interface Props {
  tone: 'success' | 'error' | 'warning';
  children: ReactNode;
}

/** A short message about something that just happened. */
export function Notice({ tone, children }: Props) {
  return (
    <div className={`${styles.notice} ${styles[tone]}`} role={tone === 'success' ? 'status' : 'alert'}>
      {children}
    </div>
  );
}
