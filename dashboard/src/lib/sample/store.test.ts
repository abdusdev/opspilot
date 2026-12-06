import { describe, expect, it } from 'vitest';
import { APPLY_MS, createSampleStore } from './store';

function setUp() {
  let time = Date.parse('2026-11-26T10:00:00Z');
  const store = createSampleStore(() => time);
  return { store, wait: (ms: number) => (time += ms) };
}

describe('rejecting in the sample data', () => {
  it('needs a reason, records it, and runs nothing', () => {
    const { store, wait } = setUp();
    expect(store.reject(12, 'sam@example.test', '  ')).toMatchObject({ ok: false, status: 400 });
    expect(store.reject(12, 'sam@example.test', ' Not during the demo ')).toEqual({ ok: true });
    wait(APPLY_MS);
    expect(store.find(12)).toMatchObject({
      status: 'rejected',
      approval: { status: 'rejected', by: 'sam@example.test', reason: 'Not during the demo' },
      verification: null,
    });
    expect(store.approve(12, 'sam@example.test')).toMatchObject({ ok: false, status: 409 });
  });
});

describe('approving in the sample data', () => {
  it('starts the fix, records who approved, and later verifies it', () => {
    const { store, wait } = setUp();
    expect(store.approve(12, 'sam@example.test')).toEqual({ ok: true });
    expect(store.find(12)).toMatchObject({
      status: 'executing',
      approval: { status: 'approved', by: 'sam@example.test' },
      verification: null,
    });
    wait(APPLY_MS);
    expect(store.find(12)?.status).toBe('resolved');
    expect(store.find(12)?.verification?.summary).toBe('redis is back to normal');
  });

  it('refuses a second approval and incidents that are not waiting', () => {
    const { store } = setUp();
    store.approve(12, 'sam@example.test');
    expect(store.approve(12, 'sam@example.test')).toMatchObject({ ok: false, status: 409 });
    expect(store.approve(13, 'sam@example.test')).toMatchObject({ ok: false, status: 409 });
    expect(store.approve(999, 'sam@example.test')).toMatchObject({ ok: false, status: 404 });
  });

  it('does not change the original samples', () => {
    setUp().store.approve(12, 'sam@example.test');
    expect(setUp().store.find(12)?.status).toBe('awaiting_approval');
  });
});
