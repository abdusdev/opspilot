const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Prices are whole cents everywhere; they become dollars only when shown. */
export function formatPrice(cents: number): string {
  return money.format(cents / 100);
}

/** A date and time in the reader's own format and time zone. */
export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
}
