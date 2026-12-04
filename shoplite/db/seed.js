'use strict';

const { Client } = require('pg');
const products = require('./products.json');

const UPSERT_PRODUCT = `
  INSERT INTO products (slug, name, description, price_cents, image_url)
  VALUES ($1, $2, $3, $4, $5)
  ON CONFLICT (slug) DO UPDATE
    SET name = EXCLUDED.name,
        description = EXCLUDED.description,
        price_cents = EXCLUDED.price_cents,
        image_url = EXCLUDED.image_url
`;

/** The picture for a product is a file the storefront serves. */
function imageUrl(slug) {
  return `/products/${slug}.png`;
}

/** Adds the sample products and updates the ones already there, so it is safe to run again. */
async function seed(client, log = console.log) {
  for (const { slug, name, description, priceCents } of products) {
    await client.query(UPSERT_PRODUCT, [slug, name, description, priceCents, imageUrl(slug)]);
  }
  log(`${products.length} sample products are in the database`);
}

async function main() {
  const client = new Client({
    connectionString: process.env.SHOP_DB_URL ?? 'postgresql://shop:shop@localhost:15433/shop',
  });
  await client.connect();
  try {
    await seed(client);
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`seeding failed: ${error.message}`);
    process.exit(1);
  });
}

module.exports = { imageUrl, seed };
