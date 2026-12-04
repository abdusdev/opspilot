/**
 * One purchase, one key. The shop treats requests with the same key as the same order,
 * so a double click or a retry after a lost connection cannot buy twice.
 */

import type { CartItem } from './cart';
import type { Order } from './types';

const STORAGE_KEY = 'shoplite.checkout';

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

function signature(items: CartItem[]): string {
  return items
    .map((item) => `${item.productId}:${item.quantity}`)
    .sort()
    .join(',');
}

/** Works on plain HTTP too, where crypto.randomUUID is not available. */
function newKey(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The key for buying this cart. It stays the same until the cart changes or the outcome is known. */
export function checkoutKey(items: CartItem[], storage: Storage): string {
  const cart = signature(items);
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null') as { cart?: string; key?: string } | null;
    if (saved?.cart === cart && saved.key) return saved.key;
  } catch {
    // A damaged entry is replaced.
  }
  const key = newKey();
  storage.setItem(STORAGE_KEY, JSON.stringify({ cart, key }));
  return key;
}

export function forgetCheckoutKey(storage: Storage): void {
  storage.removeItem(STORAGE_KEY);
}

/** The order inside a failed checkout's answer, when one was saved. */
export function orderIn(body: unknown): Order | undefined {
  const order = (body as { order?: Order } | null)?.order;
  return order && typeof order.id === 'number' ? order : undefined;
}

/**
 * After a failure, is the same key still needed? Yes while we do not know what happened.
 * Once the shop says the order failed, or the cart was refused, the next try is a new order.
 */
export function keepsKey(status: number, body: unknown): boolean {
  if (status === 400) return false;
  return orderIn(body)?.status !== 'payment_failed';
}
