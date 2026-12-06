import { severityBars, statusLabel, statusStyle, words } from '@/lib/status';
import styles from './badges.module.css';

export function StatusBadge({ status }: { status: string }) {
  const { tone, icon } = statusStyle(status);
  return (
    <span className={`${styles.status} ${styles[tone]}`}>
      <svg className={styles.icon} viewBox="0 0 16 16" aria-hidden="true">
        <path d={icon} />
      </svg>
      {statusLabel(status)}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: string }) {
  const filled = severityBars(severity);
  return (
    <span className={`${styles.severity} ${styles[`level${filled}`] ?? ''}`}>
      <span className={styles.bars} aria-hidden="true">
        {[1, 2, 3].map((bar) => (
          <span key={bar} className={bar <= filled ? styles.full : styles.empty} />
        ))}
      </span>
      {words(severity)}
    </span>
  );
}
