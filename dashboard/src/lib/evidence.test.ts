import { describe, expect, it } from 'vitest';
import { evidenceAnchor } from './evidence';

describe('evidence anchors', () => {
  it('are safe to use in an address', () => {
    expect(evidenceAnchor('E1')).toBe('evidence-E1');
    expect(evidenceAnchor('E 1"#x')).toBe('evidence-E-1--x');
  });
});
