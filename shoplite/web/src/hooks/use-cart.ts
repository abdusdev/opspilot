'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { addItem, CartItem, cartCount, parseCart, removeItem, setQuantity } from '@/lib/cart';

const STORAGE_KEY = 'shoplite.cart';
const CHANGED = 'shoplite:cart';

// Used when the browser refuses storage; the cart then lasts until the page is closed.
let memory = '[]';

function read(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? memory;
  } catch {
    return memory;
  }
}

function write(items: CartItem[]): void {
  memory = JSON.stringify(items);
  try {
    window.localStorage.setItem(STORAGE_KEY, memory);
  } catch {
    // Kept in memory only.
  }
  window.dispatchEvent(new Event(CHANGED));
}

function change(update: (items: CartItem[]) => CartItem[]): void {
  write(update(parseCart(read())));
}

/** Also follows changes made in other tabs. */
function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener('storage', onChange);
  };
}

const actions = {
  add: (productId: number) => change((items) => addItem(items, productId)),
  setQuantity: (productId: number, quantity: number) =>
    change((items) => setQuantity(items, productId, quantity)),
  remove: (productId: number) => change((items) => removeItem(items, productId)),
  clear: () => write([]),
};

export function useCart() {
  // null on the server and on the first render, before the browser's storage can be read.
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const items = useMemo(() => parseCart(stored), [stored]);
  return { ready: stored !== null, items, count: cartCount(items), ...actions };
}
