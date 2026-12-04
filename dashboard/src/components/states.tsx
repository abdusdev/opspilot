import type { ReactNode } from 'react';
import styles from './states.module.css';

export function Loading({ children }: { children: ReactNode }) {
  return (
    <p role="status" className={styles.loading}>
      <span className={styles.spinner} aria-hidden="true" />
      {children}
    </p>
  );
}

/** Something could not be fetched. Says why, and offers another try. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={styles.box} role="alert">
      <p>{message}</p>
      <button type="button" className="button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

/** There is nothing to show, and what to do about it. */
export function Empty({ children }: { children: ReactNode }) {
  return <div className={styles.box}>{children}</div>;
}

/** What is on screen may be out of date, because the latest update failed. */
export function Stale({ message }: { message: string }) {
  return (
    <p className={styles.stale} role="alert">
      This page could not be updated, so it may be out of date. {message}
    </p>
  );
}
