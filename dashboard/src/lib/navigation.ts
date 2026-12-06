export const NAV_LINKS = [
  { href: '/', label: 'Incidents' },
  { href: '/ask', label: 'Ask' },
] as const;

/** Whether a navigation link belongs to the page being shown. An incident's page belongs to Incidents. */
export function isCurrent(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/' || pathname.startsWith('/incidents/');
  return pathname === href || pathname.startsWith(`${href}/`);
}
