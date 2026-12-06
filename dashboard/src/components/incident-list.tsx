'use client';

import { useResource } from '@/hooks/use-resource';
import { listIncidents } from '@/lib/api';
import { newestFirst } from '@/lib/incident';
import { IncidentTable } from './incident-table';

export function IncidentList() {
  const { data, error, reload } = useResource(listIncidents);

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
  return <IncidentTable incidents={newestFirst(data)} />;
}
