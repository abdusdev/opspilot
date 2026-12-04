import { evidenceAnchor } from '@/lib/evidence';
import { words } from '@/lib/status';
import type { IncidentDetail } from '@/lib/types';
import styles from './root-cause-section.module.css';
import { Stage, type StageState } from './stage';

/** The AI's conclusion, with the evidence it rests on one click away. */
export function RootCauseSection({ incident, state }: { incident: IncidentDetail; state: StageState }) {
  const { root_cause: cause, evidence, status } = incident;

  if (!cause) {
    return (
      <Stage title="Root cause" state={state}>
        <p className="muted">
          {status === 'no_incident'
            ? 'Nothing was found to be wrong.'
            : state === 'skipped'
              ? 'No cause was established.'
              : 'Not established yet.'}
        </p>
      </Stage>
    );
  }

  const known = new Set(evidence.map((item) => item.id));
  return (
    <Stage title="Root cause" state={state}>
      <p className={styles.component}>{cause.component}</p>
      <p>{cause.explanation}</p>
      <dl className="facts">
        <dt>Confidence</dt>
        <dd>{words(cause.confidence)}</dd>
        <dt>Rests on</dt>
        <dd className={styles.cited}>
          {cause.evidence_ids.length === 0 && 'No evidence is cited.'}
          {cause.evidence_ids.map((id) =>
            known.has(id) ? (
              <a key={id} href={`#${evidenceAnchor(id)}`}>
                <code>{id}</code>
                <span className="visually-hidden"> evidence</span>
              </a>
            ) : (
              <span key={id}>
                <code>{id}</code> (not in the list)
              </span>
            ),
          )}
        </dd>
      </dl>
    </Stage>
  );
}
