export type OrderStatus = 'pending' | 'paid' | 'payment_failed';

export interface OrderItem {
  productId: number;
  name: string;
  /** The price paid, which stays the same if the product's price changes later. */
  unitPriceCents: number;
  quantity: number;
}

export interface Order {
  id: number;
  status: OrderStatus;
  totalCents: number;
  failureReason: string | null;
  createdAt: string;
  items: OrderItem[];
}
