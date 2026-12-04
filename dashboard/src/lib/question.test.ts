import { describe, expect, it } from 'vitest';
import { cleanQuestion, QUESTION_LIMIT } from './question';

describe('a question', () => {
  it('is tidied before it is sent', () => {
    expect(cleanQuestion('  Why is\n checkout slow?  ')).toBe('Why is checkout slow?');
  });

  it('is not sent empty or far too long', () => {
    for (const text of ['', '   ', '\n\t', 'x'.repeat(QUESTION_LIMIT + 1)]) expect(cleanQuestion(text)).toBeNull();
  });
});
