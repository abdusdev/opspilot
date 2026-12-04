import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addItem, cartCount, cartLines, parseCart, quantityOf, removeItem, setQuantity } from './cart.ts';
import type { Product } from './types.ts';

function product(id: number, priceCents: number): Product {
  return { id, priceCents, slug: `p${id}`, name: `Product ${id}`, description: '', imageUrl: '' };
}

test('adding a product twice raises its quantity', () => {
  const items = addItem(addItem(addItem([], 1), 2), 1);
  assert.deepEqual(items, [
    { productId: 1, quantity: 2 },
    { productId: 2, quantity: 1 },
  ]);
  assert.equal(cartCount(items), 3);
  assert.equal(quantityOf(items, 1), 2);
});

test('a quantity stops at 99', () => {
  assert.deepEqual(addItem([{ productId: 1, quantity: 99 }], 1), [{ productId: 1, quantity: 99 }]);
});

test('changing a quantity keeps it between 1 and 99', () => {
  const items = [
    { productId: 1, quantity: 3 },
    { productId: 2, quantity: 1 },
  ];
  assert.equal(quantityOf(setQuantity(items, 1, 4), 1), 4);
  assert.equal(quantityOf(setQuantity(items, 1, 0), 1), 1);
  assert.equal(quantityOf(setQuantity(items, 1, 150), 1), 99);
  assert.equal(quantityOf(setQuantity(items, 1, 4), 2), 1);
});

test('removing takes out only that product', () => {
  assert.deepEqual(removeItem([{ productId: 1, quantity: 3 }, { productId: 2, quantity: 1 }], 1), [
    { productId: 2, quantity: 1 },
  ]);
});

test('ignores a stored cart that is damaged', () => {
  for (const stored of [null, '', 'not json', '{}', '5', '[null]']) assert.deepEqual(parseCart(stored), []);
  const mixed = '[{"productId":1,"quantity":500},{"productId":"2","quantity":1},{"productId":3,"quantity":0}]';
  assert.deepEqual(parseCart(mixed), [{ productId: 1, quantity: 99 }]);
});

test('prices the cart from the product list', () => {
  const items = [
    { productId: 1, quantity: 2 },
    { productId: 2, quantity: 1 },
    { productId: 9, quantity: 4 },
  ];
  const { lines, totalCents } = cartLines(items, [product(1, 950), product(2, 5900)]);
  assert.equal(lines.length, 2);
  assert.equal(totalCents, 7800);
});
