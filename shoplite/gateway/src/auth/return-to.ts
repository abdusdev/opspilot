/**
 * Where to go after signing in. Only a path on this site is accepted,
 * so a crafted link cannot send someone elsewhere.
 */
export function safeReturnTo(value: unknown): string {
  // One leading slash, not "//host" or "/\host", and no spaces or control characters.
  return typeof value === 'string' && /^\/(?![/\\])[\x21-\x5b\x5d-\x7e]*$/.test(value) ? value : '/';
}
