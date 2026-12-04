import { describe, expect, it } from 'vitest';
import { APPLY_MS, createSampleStore, STEP_MS } from './store';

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

describe('asking the sample data', () => {
  it('starts an investigation that finishes after a few steps', () => {
    const { store, wait } = setUp();
    const id = store.ask('Why is checkout slow?');
    expect(id).toBe(15);
    expect(store.list()[0]).toMatchObject({ incident_id: id, status: 'investigating', question: 'Why is checkout slow?' });
    wait(STEP_MS * 3);
    expect(store.find(id)).toMatchObject({ status: 'no_incident' });
    expect(store.find(id)?.timeline.map((step) => step.step_id)).toEqual([1, 2, 3, 4]);
  });
});
