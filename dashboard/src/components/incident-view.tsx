'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { useResource } from '@/hooks/use-resource';
import { getIncident } from '@/lib/api';
import { formatTime } from '@/lib/format';
import { timeOf } from '@/lib/incident';
import { isFinished, stageStates } from '@/lib/stages';
import { titleOf } from '@/lib/summary';
import type { IncidentDetail } from '@/lib/types';
import { StatusBadge } from './badges';
import { DetectedSection } from './detected-section';
import { EvidenceSection } from './evidence-section';
import { FixSection } from './fix-section';
import { ResultSection } from './result-section';
import { LoadError, Loading, Stale } from './states';
import { RootCauseSection } from './root-cause-section';
import { Timeline } from './timeline';
import styles from './incident-view.module.css';

const REFRESH_MS = 3000;

/** An open incident keeps changing, so it is fetched again; a finished one is not. */
const refreshAfter = (incident: IncidentDetail) => (isFinished(incident.status) ? null : REFRESH_MS);

export function IncidentView({ id }: { id: number }) {
  const load = useCallback((signal: AbortSignal) => getIncident(id, signal), [id]);
  const { data: incident, error, reload } = useResource(load, refreshAfter);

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
  if (!incident) {
    return (
      <>
        <h1>Incident {id}</h1>
        {error ? <LoadError message={error.message} onRetry={reload} /> : <Loading>Loading the incident…</Loading>}
      </>
    );
  }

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
        {/* The decision is far down the page, especially on a phone. */}
        {incident.status === 'awaiting_approval' && (
          <p className={styles.waiting}>
            <a href="#proposed-fix">A fix is waiting for your decision</a>
          </p>
        )}
      </header>
      {error && <Stale message={error.message} />}
      <div className={styles.columns}>
        <div>
          <DetectedSection incident={incident} />
          <EvidenceSection evidence={incident.evidence} state={stages.evidence} />
          <RootCauseSection incident={incident} state={stages.cause} />
          <FixSection incident={incident} state={stages.fix} onDecided={reload} />
          <ResultSection incident={incident} state={stages.result} />
        </div>
        <Timeline id={incident.incident_id} saved={incident.timeline} open={!isFinished(incident.status)} />
      </div>
    </>
  );
}
