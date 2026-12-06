'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { useResource } from '@/hooks/use-resource';
import { getIncident } from '@/lib/api';
import { formatTime } from '@/lib/format';
import { timeOf } from '@/lib/incident';
import { stageStates } from '@/lib/stages';
import { titleOf } from '@/lib/summary';
import { StatusBadge } from './badges';
import { DetectedSection } from './detected-section';
import { EvidenceSection } from './evidence-section';
import { FixSection } from './fix-section';
import { RootCauseSection } from './root-cause-section';
import styles from './incident-view.module.css';

export function IncidentView({ id }: { id: number }) {
  const load = useCallback((signal: AbortSignal) => getIncident(id, signal), [id]);
  const { data: incident, error, reload } = useResource(load);

  if (!incident && error?.status === 404) {
    return (
      <>
        <h1>No incident {id}</h1>
        <p>
          <Link href="/">See all incidents</Link>
        </p>
      </>
    );
  }
  if (!incident && error) {
    return (
      <div role="alert">
        <h1>Incident {id}</h1>
        <p>{error.message}</p>
        <button type="button" className="button" onClick={reload}>
          Try again
        </button>
      </div>
    );
  }
  if (!incident) return <p role="status">Loading incident {id}…</p>;

  const stages = stageStates(incident);

  return (
    <>
      <p className={styles.back}>
        <Link href="/">All incidents</Link>
      </p>
      <header className={styles.header}>
        <h1>{titleOf(incident)}</h1>
        <p className={styles.meta}>
          <StatusBadge status={incident.status} />
          <span>
            Incident {incident.incident_id}, {formatTime(timeOf(incident))}
          </span>
        </p>
      </header>
      <div className={styles.thread}>
        <DetectedSection incident={incident} />
        <EvidenceSection evidence={incident.evidence} state={stages.evidence} />
        <RootCauseSection incident={incident} state={stages.cause} />
        <FixSection incident={incident} state={stages.fix} onDecided={reload} />
      </div>
    </>
  );
}
