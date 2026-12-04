import { useId, type ReactNode } from 'react';
import styles from './stage.module.css';

/** `done` happened, `now` is where things stand, `later` is still to come, `skipped` never will. */
export type StageState = 'done' | 'now' | 'later' | 'skipped';

const SPOKEN: Record<StageState, string> = {
  done: 'done',
  now: 'in progress',
  later: 'not yet',
  skipped: 'did not happen',
};

interface Props {
  title: string;
  state: StageState;
  /** A decision a person has to make, drawn as a diamond. */
  gate?: boolean;
  /** So a link can lead here. */
  id?: string;
  children: ReactNode;
}

/** One step of an incident's story. The steps hang on one line, in the order they happen. */
export function Stage({ title, state, gate = false, id, children }: Props) {
  const heading = useId();
  return (
    <section
      id={id}
      className={`${styles.stage} ${styles[state]} ${gate ? styles.gate : ''}`}
      aria-labelledby={heading}
    >
      <span className={styles.node} aria-hidden="true" />
      <h2 id={heading} className={styles.title}>
        {title} <span className="visually-hidden">({SPOKEN[state]})</span>
      </h2>
      {children}
    </section>
  );
}
