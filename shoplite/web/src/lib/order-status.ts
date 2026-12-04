import type { OrderStatus } from './types';

/** The words and colour for each state an order can be in. */
export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: 'success' | 'error' | 'warning' }> = {
  paid: { label: 'Paid', tone: 'success' },
  payment_failed: { label: 'Payment failed', tone: 'error' },
  pending: { label: 'Processing', tone: 'warning' },
};
