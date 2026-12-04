// Steady checkout traffic against the gateway, so that faults have something to break.
// How to run it: ../README.md, "Load testing".
import { check, fail } from 'k6';
import http from 'k6/http';

const GATEWAY_URL = __ENV.GATEWAY_URL || 'http://localhost:4000';
const TOKEN = __ENV.LOAD_TEST_TOKEN || '';
const RATE = Number(__ENV.LOAD_RATE || 20);
const authorization = { Authorization: `Bearer ${TOKEN}` };

export const options = {
  scenarios: {
    checkout: {
      // A fixed arrival rate keeps the pressure on even when the shop slows down.
      executor: 'constant-arrival-rate',
      rate: RATE,
      timeUnit: '1s',
      duration: __ENV.LOAD_DURATION || '10m',
      preAllocatedVUs: RATE * 2,
      maxVUs: RATE * 20,
    },
  },
};

/** Stops at once, with the reason, if the shop is not ready for a load test. */
export function setup() {
  const signedIn = http.get(`${GATEWAY_URL}/orders`, { headers: authorization });
  if (signedIn.status !== 200) {
    fail(
      `The gateway did not accept the load-test token (status ${signedIn.status}). ` +
        'Is it running with LOAD_TEST_ENABLED=true and the same LOAD_TEST_TOKEN?',
    );
  }
  const products = http.get(`${GATEWAY_URL}/products`);
  if (products.status !== 200) fail(`Could not read the products (status ${products.status}).`);

  return { productIds: products.json().map((product) => product.id), run: Date.now() };
}

/** One checkout of one random product. */
export default function ({ productIds, run }) {
  const productId = productIds[Math.floor(Math.random() * productIds.length)];
  const response = http.post(`${GATEWAY_URL}/checkout`, JSON.stringify({ items: [{ productId, quantity: 1 }] }), {
    headers: {
      ...authorization,
      'Content-Type': 'application/json',
      'Idempotency-Key': `k6-${run}-${__VU}-${__ITER}`,
    },
  });
  check(response, { 'order was paid': (r) => r.status === 201 });
}
