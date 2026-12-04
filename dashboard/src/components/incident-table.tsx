'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatTime } from '@/lib/format';
import { serviceOf, severityOf, timeOf } from '@/lib/incident';
import type { IncidentRecord } from '@/lib/types';
import { SeverityBadge, StatusBadge } from './badges';
import styles from './incident-table.module.css';

export function IncidentTable({ incidents }: { incidents: IncidentRecord[] }) {
  const router = useRouter();

  return (
    <table className={styles.table}>
      <caption className="visually-hidden">Incidents, newest first</caption>
      <thead>
        <tr>
          <th scope="col">Incident</th>
          <th scope="col">Service</th>
          <th scope="col">Status</th>
          <th scope="col">Severity</th>
          <th scope="col">Time</th>
        </tr>
      </thead>
      <tbody>
        {incidents.map((incident) => {
          const href = `/incidents/${incident.incident_id}`;
          const severity = severityOf(incident);
          return (
            // The link is what keyboards and screen readers use. Clicking elsewhere in the row is a shortcut.
            <tr
              key={incident.incident_id}
              onClick={(event) => {
                if (!(event.target as HTMLElement).closest('a') && !window.getSelection()?.toString()) router.push(href);
              }}
            >
              <th scope="row">
                <Link href={href}>Incident {incident.incident_id}</Link>
              </th>
              <td data-label="Service">{serviceOf(incident) ?? '—'}</td>
              <td data-label="Status">
                <StatusBadge status={incident.status} />
              </td>
              <td data-label="Severity">{severity ? <SeverityBadge severity={severity} /> : '—'}</td>
              <td data-label="Time">{formatTime(timeOf(incident))}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
