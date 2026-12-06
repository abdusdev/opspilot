const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Prices are whole cents everywhere; they become dollars only when shown. */
export function formatPrice(cents: number): string {
  return money.format(cents / 100);
}
