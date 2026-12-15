import { createHmac } from 'node:crypto';
import { emailFrom } from './auth';
import { RESULT_FROM, statusAfterProposal } from './status';

const SECRET = 'a-test-secret-that-is-long-enough-1234';
const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

function token(claims: object, secret = SECRET): string {
  const data = `${part({ alg: 'HS256' })}.${part(claims)}`;
  return `${data}.${createHmac('sha256', secret).update(data).digest('base64url')}`;
}

describe('emailFrom', () => {
  const claims = { sub: 'a@example.com', aud: 'opspilot-api', exp: 2_000 };

  it('gives the email of a good token', () => {
    expect(emailFrom(token(claims), SECRET, 1_000)).toBe('a@example.com');
  });

  it.each([
    ['signed with another secret', token(claims, 'another-secret-that-is-long-enough-99')],
    ['that has expired', token({ ...claims, exp: 500 })],
    ['meant for someone else', token({ ...claims, aud: 'dashboard' })],
    ['that is not a token', 'nonsense'],
  ])('refuses a token %s', (_, bad) => {
    expect(emailFrom(bad, SECRET, 1_000)).toBeNull();
  });
});

describe('statuses', () => {
  it('asks for approval only when there is something to do', () => {
    expect(statusAfterProposal('restart_container')).toBe('awaiting_approval');
    expect(statusAfterProposal('none')).toBe('failed');
  });

  it('lets only an executed fix be reported as resolved', () => {
    expect(RESULT_FROM.resolved).toEqual(['executing']);
  });
});
