/** An incident ID from a web address, or null if it cannot be one. */
export function parseIncidentId(value: string): number | null {
  return /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null;
}
