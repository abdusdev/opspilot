import assert from 'node:assert/strict';
import { test } from 'node:test';
import { safeReturnTo, signInHref } from './return-to.ts';

test('keeps a page on this site', () => {
  assert.equal(safeReturnTo('/orders/3'), '/orders/3');
  assert.equal(signInHref('/checkout'), '/signin?returnTo=%2Fcheckout');
});

test('replaces anything that could leave the site with the home page', () => {
  for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '', undefined, ['/a']]) {
    assert.equal(safeReturnTo(bad), '/');
  }
});
