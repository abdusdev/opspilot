import { serviceOf } from './incident';
import { statusLabel } from './status';
import type { IncidentRecord } from './types';

/** An empty string means "any". */
export interface Filters {
  status: string;
  service: string;
}

/** Filters live in the address, so a filtered list can be bookmarked and shared. */
export function readFilters(params: { get(name: string): string | null }): Filters {
  return { status: params.get('status') ?? '', service: params.get('service') ?? '' };
}

export function filterQuery(filters: Filters): string {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
  return query ? `?${query}` : '';
}

export function applyFilters<T extends IncidentRecord>(incidents: T[], { status, service }: Filters): T[] {
  return incidents.filter(
    (incident) => (!status || incident.status === status) && (!service || serviceOf(incident) === service),
  );
}

/** The services that have incidents. The chosen one is kept even if it has none. */
export function serviceOptions(incidents: IncidentRecord[], chosen: string): string[] {
  const services = [...incidents.map(serviceOf), chosen].filter((name): name is string => Boolean(name));
  return [...new Set(services)].sort();
}

/** Why a filtered list is empty. */
export function emptyReason({ status, service }: Filters): string {
  const parts = [status && `status “${statusLabel(status)}”`, service && `service “${service}”`].filter(Boolean);
  return `No incidents have ${parts.join(' and ')}.`;
}
