/**
 * The page to go back to after signing in. Only a path on this site is accepted,
 * so a crafted link cannot send someone elsewhere. The gateway applies the same rule.
 */
export function safeReturnTo(value: unknown): string {
  // One leading slash, not "//host" or "/\host", and no spaces or control characters.
  return typeof value === 'string' && /^\/(?![/\\])[\x21-\x5b\x5d-\x7e]*$/.test(value) ? value : '/';
}

export function signInHref(returnTo: string): string {
  return `/signin?returnTo=${encodeURIComponent(safeReturnTo(returnTo))}`;
}
