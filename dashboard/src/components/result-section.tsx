import { formatTime } from '@/lib/format';
import { outcomeOf } from '@/lib/result';
import type { IncidentDetail } from '@/lib/types';
import styles from './result-section.module.css';
import { Stage, type StageState } from './stage';

/** Whether the fix worked, and how that was checked. */
export function ResultSection({ incident, state }: { incident: IncidentDetail; state: StageState }) {
  const { status, verification } = incident;
  const { text, tone } = outcomeOf(status);

  return (
    <Stage title="Result" state={state}>
      {/* Announced when it changes, which can happen while the page is open. */}
      <div role="status" className={`${styles.outcome} ${styles[tone] ?? ''}`}>
        <p className={styles.text}>{text}</p>
        {verification && (
          <dl className="facts">
            <dt>Checked</dt>
            <dd>{verification.summary}</dd>
            <dt>At</dt>
            <dd>{formatTime(verification.checked_at)}</dd>
          </dl>
        )}
      </div>
    </Stage>
  );
}
