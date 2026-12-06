/** The element ID of an evidence item, so a conclusion can link to it. */
export function evidenceAnchor(id: string): string {
  return `evidence-${id.replace(/[^A-Za-z0-9_-]/g, '-')}`;
}
