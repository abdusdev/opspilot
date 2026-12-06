import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkoutKey, forgetCheckoutKey, keepsKey, orderIn } from './checkout.ts';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

const cart = [
  { productId: 1, quantity: 2 },
  { productId: 2, quantity: 1 },
];

test('the same cart keeps the same key, in any order', () => {
  const storage = memoryStorage();
  const key = checkoutKey(cart, storage);
  assert.match(key, /^[0-9a-f]{32}$/);
  assert.equal(checkoutKey([...cart].reverse(), storage), key);
});

test('a changed cart or a finished purchase gets a new key', () => {
  const storage = memoryStorage();
  const key = checkoutKey(cart, storage);
  assert.notEqual(checkoutKey([cart[0]], storage), key);

  const again = checkoutKey(cart, storage);
  forgetCheckoutKey(storage);
  assert.notEqual(checkoutKey(cart, storage), again);
});

test('keeps the key only while the outcome is unknown', () => {
  const failed = { order: { id: 3, status: 'payment_failed' } };
  assert.equal(keepsKey(402, failed), false);
  assert.equal(keepsKey(502, failed), false);
  assert.equal(keepsKey(400, null), false);
  for (const [status, body] of [[0, null], [502, null], [503, null], [504, null]] as const) {
    assert.equal(keepsKey(status, body), true);
  }
  assert.equal(keepsKey(409, { order: { id: 3, status: 'pending' } }), true);
});

test('finds the saved order in a failed answer', () => {
  assert.equal(orderIn({ order: { id: 3 } })?.id, 3);
  assert.equal(orderIn({ message: 'no' }), undefined);
  assert.equal(orderIn(null), undefined);
});
