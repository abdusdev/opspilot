'use client';

import type { Filters } from '@/lib/filters';
import { STATUS_LABELS } from '@/lib/status';
import styles from './incident-filters.module.css';

interface Props {
  filters: Filters;
  services: string[];
  onChange: (filters: Filters) => void;
}

export function IncidentFilters({ filters, services, onChange }: Props) {
  return (
    <div className={styles.bar} role="group" aria-label="Filter incidents">
      <label className={styles.field}>
        Status
        <select value={filters.status} onChange={(event) => onChange({ ...filters, status: event.target.value })}>
          <option value="">Any status</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.field}>
        Service
        <select value={filters.service} onChange={(event) => onChange({ ...filters, service: event.target.value })}>
          <option value="">Any service</option>
          {services.map((service) => (
            <option key={service} value={service}>
              {service}
            </option>
          ))}
        </select>
      </label>
      {(filters.status || filters.service) && (
        <button type="button" className="button button-quiet" onClick={() => onChange({ status: '', service: '' })}>
          Clear filters
        </button>
      )}
    </div>
  );
}
