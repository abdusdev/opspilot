import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { gatewayUrl, isPublicPath } from './proxy.ts';

const original = process.env.GATEWAY_URL;
afterEach(() => {
  if (original === undefined) delete process.env.GATEWAY_URL;
  else process.env.GATEWAY_URL = original;
});

test('allows the shop areas of the gateway', () => {
  for (const path of [['products'], ['checkout'], ['orders', '7'], ['auth', 'me']]) {
    assert.equal(isPublicPath(path), true, path.join('/'));
  }
});

test('blocks internal and unusual paths', () => {
  for (const path of [[], ['health'], ['metrics'], ['orders', '..', 'metrics'], ['orders', 'a/b']]) {
    assert.equal(isPublicPath(path), false, path.join('/'));
  }
});

test('reads the gateway address from configuration', () => {
  delete process.env.GATEWAY_URL;
  assert.equal(gatewayUrl(), 'http://localhost:4000');
  process.env.GATEWAY_URL = 'http://gateway:4000/';
  assert.equal(gatewayUrl(), 'http://gateway:4000');
});
