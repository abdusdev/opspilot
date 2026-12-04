export interface Product {
  id: number;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  imageUrl: string;
}

export interface User {
  id: number;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export type OrderStatus = 'pending' | 'paid' | 'payment_failed';

export interface OrderItem {
  productId: number;
  name: string;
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
