'use client';

import { useState } from 'react';
import { ApiError, approveFix } from '@/lib/api';
import { actionPhrase } from '@/lib/proposal';
import { sendOnce } from '@/lib/send-once';
import type { Proposal } from '@/lib/types';
import { ConfirmDialog } from './confirm-dialog';
import styles from './decision.module.css';

interface Props {
  id: number;
  proposal: Proposal;
  /** Called once the API has accepted the decision, or said it was already made. */
  onDecided: () => void;
}

/** The buttons a person decides with. Shown only while the incident awaits approval. */
export function Decision({ id, proposal, onDecided }: Props) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approve] = useState(() => sendOnce(() => approveFix(id)));

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!(await approve())) return;
      setSent(true);
      setAsking(false);
      onDecided();
    } catch (failure) {
      setError((failure as Error).message);
      // Someone else decided first: show what they decided.
      if (failure instanceof ApiError && failure.status === 409) onDecided();
    } finally {
      setBusy(false);
    }
  };

  if (sent) return <p role="status">Approved. Applying the fix.</p>;

  return (
    <div className={styles.actions}>
      <button type="button" className="button" onClick={() => setAsking(true)}>
        Approve
      </button>
      {asking && (
        <ConfirmDialog
          title={`${actionPhrase(proposal)}?`}
          confirmLabel="Approve fix"
          busy={busy}
          error={error}
          onConfirm={confirm}
          onClose={() => {
            setAsking(false);
            setError(null);
          }}
        >
          <p>
            Approving runs <code>{proposal.action}</code> on <code>{proposal.target}</code> now. The risk is rated{' '}
            {proposal.risk}.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
