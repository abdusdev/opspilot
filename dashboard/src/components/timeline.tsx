'use client';

import { useStepStream, type Connection } from '@/hooks/use-step-stream';
import { mergeSteps } from '@/lib/steps';
import { words } from '@/lib/status';
import type { Step } from '@/lib/types';
import styles from './timeline.module.css';

const CONNECTION_TEXT: Record<Connection, string> = {
  connecting: 'Connecting…',
  live: 'Updating live',
  lost: 'Connection lost. Reconnecting…',
};

interface Props {
  id: number;
  /** The steps that came with the incident. */
  saved: Step[];
  /** false once nothing more can happen. */
  open: boolean;
}

/** What the agents did, as they do it. */
export function Timeline({ id, saved, open }: Props) {
  const { steps: streamed, connection } = useStepStream(id, open);
  const steps = mergeSteps(saved, streamed);

  return (
    <section className={styles.timeline} aria-labelledby="timeline-heading">
      <h2 id="timeline-heading" className={styles.title}>
        Investigation timeline
      </h2>
      {open && (
        <p role="status" className={`${styles.connection} ${styles[connection]}`}>
          {CONNECTION_TEXT[connection]}
        </p>
      )}
      {steps.length === 0 ? (
        <p className="muted">{open ? 'No steps yet.' : 'No steps were recorded.'}</p>
      ) : (
        <ol className={styles.steps} role="log" aria-label="Agent steps">
          {steps.map((step) => (
            <li key={step.step_id} className={styles.step}>
              <span className={styles.agent}>{words(step.agent)}</span>
              {step.message}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
