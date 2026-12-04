import { evidenceAnchor } from '@/lib/evidence';
import type { Evidence } from '@/lib/types';
import styles from './evidence-section.module.css';
import { Stage, type StageState } from './stage';

const NOTHING_YET: Record<StageState, string> = {
  done: 'No evidence was recorded.',
  now: 'The investigator has not recorded any evidence yet.',
  later: 'No evidence yet.',
  skipped: 'No evidence was recorded for this incident.',
};

/** The facts the conclusion rests on. */
export function EvidenceSection({ evidence, state }: { evidence: Evidence[]; state: StageState }) {
  return (
    <Stage title="Evidence" state={state}>
      {evidence.length === 0 ? (
        <p className="muted">{NOTHING_YET[state]}</p>
      ) : (
        <ul className={styles.list}>
          {evidence.map((item) => (
            <li key={item.id} id={evidenceAnchor(item.id)} className={styles.item} tabIndex={-1}>
              <code className={styles.id}>{item.id}</code>
              <p className={styles.summary}>{item.summary}</p>
              <p className={styles.tool}>
                from <code>{item.tool}</code>
              </p>
            </li>
          ))}
        </ul>
      )}
    </Stage>
  );
}
