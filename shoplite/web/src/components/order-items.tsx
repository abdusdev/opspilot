import { formatPrice } from '@/lib/format';
import type { OrderItem } from '@/lib/types';
import styles from './order-items.module.css';

/** What is being bought, or was bought, and what it costs. */
export function OrderItems({ items, totalCents }: { items: OrderItem[]; totalCents: number }) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Item</th>
          <th scope="col">Quantity</th>
          <th scope="col">Price</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.productId}>
            <td>
              {item.name}
              <span className={styles.each}>{formatPrice(item.unitPriceCents)} each</span>
            </td>
            <td>{item.quantity}</td>
            <td>{formatPrice(item.unitPriceCents * item.quantity)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row" colSpan={2}>
            Total
          </th>
          <td>{formatPrice(totalCents)}</td>
        </tr>
      </tfoot>
    </table>
  );
}
