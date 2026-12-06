'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useResource } from '@/hooks/use-resource';
import { listIncidents } from '@/lib/api';
import { applyFilters, emptyReason, filterQuery, readFilters, serviceOptions, type Filters } from '@/lib/filters';
import { newestFirst } from '@/lib/incident';
import { IncidentFilters } from './incident-filters';
import { IncidentTable } from './incident-table';

export function IncidentList() {
  const { data, error, reload } = useResource(listIncidents);
  const router = useRouter();
  const pathname = usePathname();
  const filters = readFilters(useSearchParams());

  const setFilters = (next: Filters) => router.replace(`${pathname}${filterQuery(next)}`, { scroll: false });

  if (!data && error) {
    return (
      <div role="alert">
        <p>{error.message}</p>
        <button type="button" className="button" onClick={reload}>
          Try again
        </button>
      </div>
    );
  }
  if (!data) return <p role="status">Loading incidents…</p>;
  if (data.length === 0) return <p>No incidents yet.</p>;

  const shown = newestFirst(applyFilters(data, filters));
  return (
    <>
      <IncidentFilters filters={filters} services={serviceOptions(data, filters.service)} onChange={setFilters} />
      <p role="status" className="visually-hidden">
        Showing {shown.length} of {data.length} incidents
      </p>
      {shown.length > 0 ? <IncidentTable incidents={shown} /> : <p>{emptyReason(filters)}</p>}
    </>
  );
}
