import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDate, formatPrice } from './format.ts';

test('shows cents as dollars', () => {
  assert.equal(formatPrice(950), '$9.50');
  assert.equal(formatPrice(5900), '$59.00');
  assert.equal(formatPrice(123456), '$1,234.56');
});

test('shows when something happened', () => {
  assert.match(formatDate('2026-03-05T12:00:00.000Z'), /2026/);
});
