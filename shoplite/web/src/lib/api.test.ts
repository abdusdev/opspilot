import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { api, ApiError } from './api.ts';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function respondWith(status: number, body: string) {
  globalThis.fetch = async () => new Response(body, { status });
}

async function failure(): Promise<ApiError> {
  return api('/products').then(
    () => assert.fail('expected an error'),
    (error: ApiError) => error,
  );
}

test('returns the JSON body of a successful call', async () => {
  respondWith(200, '[{"id":1}]');
  assert.deepEqual(await api('/products'), [{ id: 1 }]);
});

test('uses the message the server sent', async () => {
  respondWith(503, '{"message":"Products are unavailable right now. Try again."}');
  const error = await failure();
  assert.equal(error.status, 503);
  assert.deepEqual(error.body, { message: 'Products are unavailable right now. Try again.' });
  assert.equal(error.message, 'Products are unavailable right now. Try again.');
});

test('joins validation messages and copes with a body that is not JSON', async () => {
  respondWith(400, '{"message":["quantity is too large","items is empty"]}');
  assert.equal((await failure()).message, 'quantity is too large. items is empty');
  respondWith(500, '<html>');
  assert.equal((await failure()).message, 'Something went wrong (status 500). Try again.');
});

test('explains a network failure', async () => {
  globalThis.fetch = async () => {
    throw new TypeError('fetch failed');
  };
  const error = await failure();
  assert.equal(error.status, 0);
  assert.match(error.message, /could not reach the shop/);
});
