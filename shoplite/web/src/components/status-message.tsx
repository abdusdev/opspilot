import type { ReactNode } from 'react';
import styles from './status-message.module.css';

interface Props {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  /** Errors are announced to screen readers as soon as they appear. */
  isError?: boolean;
}

/** What a page shows when it has nothing else to show: empty, or something failed. */
export function StatusMessage({ title, children, action, isError }: Props) {
  return (
    <div className={styles.status} role={isError ? 'alert' : undefined}>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
