import { ORDER_STATUS } from '@/lib/order-status';
import type { OrderStatus } from '@/lib/types';
import styles from './status-badge.module.css';

export function StatusBadge({ status }: { status: OrderStatus }) {
  const { label, tone } = ORDER_STATUS[status];
  return <span className={`${styles.badge} ${styles[tone]}`}>{label}</span>;
}
