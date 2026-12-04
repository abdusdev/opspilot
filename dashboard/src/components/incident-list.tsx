'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useResource } from '@/hooks/use-resource';
import { listIncidents } from '@/lib/api';
import { applyFilters, emptyReason, filterQuery, readFilters, serviceOptions, type Filters } from '@/lib/filters';
import { newestFirst } from '@/lib/incident';
import { IncidentFilters } from './incident-filters';
import { IncidentTable } from './incident-table';
import { Empty, LoadError, Loading, Stale } from './states';

/** New incidents appear without reloading the page. */
const refreshAfter = () => 10_000;

export function IncidentList() {
  const { data, error, reload } = useResource(listIncidents, refreshAfter);
  const router = useRouter();
  const pathname = usePathname();
  const filters = readFilters(useSearchParams());

  const setFilters = (next: Filters) => router.replace(`${pathname}${filterQuery(next)}`, { scroll: false });

  if (!data) return error ? <LoadError message={error.message} onRetry={reload} /> : <Loading>Loading incidents…</Loading>;

  const shown = newestFirst(applyFilters(data, filters));
  return (
    <>
      {error && <Stale message={error.message} />}
      {data.length === 0 ? (
        <Empty>
          <p>No incidents yet.</p>
          <p>
            One appears here when OpsPilot notices something unusual, or when you <Link href="/ask">ask a question</Link>.
          </p>
        </Empty>
      ) : (
        <>
          <IncidentFilters filters={filters} services={serviceOptions(data, filters.service)} onChange={setFilters} />
          <p role="status" className="visually-hidden">
            Showing {shown.length} of {data.length} incidents
          </p>
          {shown.length > 0 ? (
            <IncidentTable incidents={shown} />
          ) : (
            <Empty>
              <p>{emptyReason(filters)}</p>
              <button type="button" className="button button-quiet" onClick={() => setFilters({ status: '', service: '' })}>
                Show all incidents
              </button>
            </Empty>
          )}
        </>
      )}
    </>
  );
}
