/** What is in the cart. Only IDs and quantities are kept, so prices are always today's. */

import type { Product } from './types';

export interface CartItem {
  productId: number;
  quantity: number;
}

/** The same limit the shop's database applies to one order line. */
export const MAX_QUANTITY = 99;

function isCount(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0;
}

/** Reads a stored cart, dropping anything that is not a valid line. */
export function parseCart(stored: string | null): CartItem[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const items = new Map<number, number>();
  for (const entry of parsed as Partial<CartItem>[]) {
    if (isCount(entry?.productId) && isCount(entry.quantity)) {
      items.set(entry.productId, Math.min(entry.quantity, MAX_QUANTITY));
    }
  }
  return [...items].map(([productId, quantity]) => ({ productId, quantity }));
}

export function quantityOf(items: CartItem[], productId: number): number {
  return items.find((item) => item.productId === productId)?.quantity ?? 0;
}

export function cartCount(items: CartItem[]): number {
  return items.reduce((count, item) => count + item.quantity, 0);
}

export function addItem(items: CartItem[], productId: number): CartItem[] {
  if (quantityOf(items, productId) === 0) return [...items, { productId, quantity: 1 }];
  return items.map((item) =>
    item.productId === productId ? { productId, quantity: Math.min(item.quantity + 1, MAX_QUANTITY) } : item,
  );
}

/** Sets a line's quantity, kept between 1 and 99. Use removeItem to take a product out. */
export function setQuantity(items: CartItem[], productId: number, quantity: number): CartItem[] {
  const next = Math.min(Math.max(Math.trunc(quantity), 1), MAX_QUANTITY);
  return items.map((item) => (item.productId === productId ? { productId, quantity: next } : item));
}

export function removeItem(items: CartItem[], productId: number): CartItem[] {
  return items.filter((item) => item.productId !== productId);
}

export interface CartLine {
  product: Product;
  quantity: number;
  totalCents: number;
}

/** Joins the cart with the product list. Products no longer for sale are left out. */
export function cartLines(items: CartItem[], products: Product[]): { lines: CartLine[]; totalCents: number } {
  const byId = new Map(products.map((product) => [product.id, product]));
  const lines = items.flatMap((item) => {
    const product = byId.get(item.productId);
    if (!product) return [];
    return [{ product, quantity: item.quantity, totalCents: product.priceCents * item.quantity }];
  });
  return { lines, totalCents: lines.reduce((total, line) => total + line.totalCents, 0) };
}
