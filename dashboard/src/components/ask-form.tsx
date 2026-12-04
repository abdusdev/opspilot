'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, type FormEvent } from 'react';
import { ask } from '@/lib/api';
import { cleanQuestion, QUESTION_LIMIT } from '@/lib/question';
import styles from './ask-form.module.css';

export function AskForm() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useId();
  const hint = useId();
  const question = cleanQuestion(text);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!question || busy) return;
    setBusy(true);
    setError(null);
    try {
      // The page stays busy until the new investigation replaces it, so nothing is asked twice.
      router.push(`/incidents/${await ask(question)}`);
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  return (
    <form className={styles.form} onSubmit={submit}>
      <label htmlFor={field} className={styles.label}>
        What do you want to know?
      </label>
      <p id={hint} className="muted">
        For example, “Why is checkout slow?”. OpsPilot investigates and shows what it finds, step by step.
      </p>
      <textarea
        id={field}
        aria-describedby={hint}
        className={styles.text}
        rows={3}
        maxLength={QUESTION_LIMIT}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="button" disabled={!question || busy}>
        {busy ? 'Starting…' : 'Investigate'}
      </button>
    </form>
  );
}
