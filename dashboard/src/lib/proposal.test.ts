import { describe, expect, it } from 'vitest';
import { actionPhrase, approvalText } from './proposal';
import type { Proposal } from './types';

const proposal = (action: string, target: string) => ({ action, target }) as Proposal;

describe('the proposed fix in words', () => {
  it('names the action and the target', () => {
    expect(actionPhrase(proposal('restart_container', 'redis'))).toBe('Restart redis');
    expect(actionPhrase(proposal('rollback_service', 'payments'))).toBe('Roll back payments');
    expect(actionPhrase(proposal('set_config', 'orders'))).toBe('Change a setting of orders');
    expect(actionPhrase(proposal('scale_service', 'gateway'))).toBe('Scale service on gateway');
  });

  it('says where the decision stands', () => {
    const pending = { status: 'pending', by: null, at: null, reason: null } as const;
    expect(approvalText(pending, 'awaiting_approval')).toBe('Waiting for a person to decide');
    expect(approvalText(null, 'failed')).toBe('Not decided');
    expect(
      approvalText({ status: 'approved', by: 'sam@example.test', at: '2026-11-25T20:18:00Z', reason: null }, 'executing'),
    ).toMatch(/^Approved by sam@example\.test on .*2026/);
  });
});
