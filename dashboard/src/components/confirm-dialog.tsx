'use client';

import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react';
import styles from './confirm-dialog.module.css';

interface Props {
  title: string;
  confirmLabel: string;
  busy: boolean;
  error: string | null;
  children: ReactNode;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Asks before something is done. It is a real modal dialog, so focus stays in it and Escape closes it.
 * Render it only while it should be open.
 */
export function ConfirmDialog({ title, confirmLabel, busy, error, children, onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onConfirm();
  };

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      // Browsers close a dialog on a second Escape whatever onCancel says. Keep up with that.
      onClose={() => {
        if (!dialog.current?.open) onClose();
      }}
    >
      <form onSubmit={submit}>
        <h2 id={heading} className={styles.title}>
          {title}
        </h2>
        {children}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <button type="submit" className="button" disabled={busy}>
            {busy ? 'Sending…' : confirmLabel}
          </button>
          <button type="button" className="button button-quiet" disabled={busy} onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
