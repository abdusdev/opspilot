'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const products = require('../products.json');
const { imageUrl, seed } = require('../seed');

const WEB_PUBLIC = path.join(__dirname, '..', '..', 'web', 'public');

test('every product has a unique slug, a name, a description and a price', () => {
  assert.ok(products.length >= 10);
  assert.equal(new Set(products.map((product) => product.slug)).size, products.length);
  for (const product of products) {
    assert.match(product.slug, /^[a-z0-9-]+$/);
    assert.ok(product.name.trim(), `${product.slug} needs a name`);
    assert.ok(product.description.trim(), `${product.slug} needs a description`);
    assert.ok(Number.isInteger(product.priceCents) && product.priceCents > 0, `${product.slug} needs a price`);
  }
});

test('every product has a PNG picture in the storefront', () => {
  for (const product of products) {
    const file = path.join(WEB_PUBLIC, imageUrl(product.slug));
    assert.equal(fs.readFileSync(file).subarray(1, 4).toString(), 'PNG', `${file} is not a PNG`);
  }
});

test('seeding again updates products instead of duplicating them', async () => {
  const queries = [];
  const client = { query: async (sql, values) => queries.push({ sql, values }) };
  await seed(client, () => {});
  assert.equal(queries.length, products.length);
  for (const { sql } of queries) assert.match(sql, /ON CONFLICT \(slug\) DO UPDATE/);
});
