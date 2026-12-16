'use client';

import { useId, useState } from 'react';
import { ApiError, approveFix, rejectFix } from '@/lib/api';
import { actionPhrase, settingText } from '@/lib/proposal';
import { sendOnce } from '@/lib/send-once';
import type { Proposal } from '@/lib/types';
import { ConfirmDialog } from './confirm-dialog';
import styles from './decision.module.css';

export const REASON_LIMIT = 500;

interface Props {
  id: number;
  proposal: Proposal;
  /** Called once the API has accepted the decision, or said it was already made. */
  onDecided: () => void;
}

type Choice = 'approve' | 'reject';

/** The buttons a person decides with. Shown only while the incident awaits approval. */
export function Decision({ id, proposal, onDecided }: Props) {
  const [asking, setAsking] = useState<Choice | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Choice | null>(null);
  const [error, setError] = useState<string | null>(null);
  // One guard for both choices: an incident is decided once.
  const [decide] = useState(() => sendOnce((send: () => Promise<void>) => send()));
  const reasonId = useId();
  const setting = settingText(proposal);

  const open = (choice: Choice | null) => {
    setAsking(choice);
    setError(null);
  };

  const confirm = async (choice: Choice) => {
    if (choice === 'reject' && !reason.trim()) {
      setError('Say why you are rejecting this fix.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const send = choice === 'approve' ? () => approveFix(id) : () => rejectFix(id, reason.trim());
      if (!(await decide(send))) return;
      setSent(choice);
      setAsking(null);
      onDecided();
    } catch (failure) {
      setError((failure as Error).message);
      // Someone else decided first: show what they decided.
      if (failure instanceof ApiError && failure.status === 409) onDecided();
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return <p role="status">{sent === 'approve' ? 'Approved. Applying the fix.' : 'Rejected. Nothing will be run.'}</p>;
  }

  const dialog = { busy, error, onClose: () => open(null) };
  return (
    <div className={styles.actions}>
      <button type="button" className="button" onClick={() => open('approve')}>
        Approve
      </button>
      <button type="button" className="button button-quiet" onClick={() => open('reject')}>
        Reject
      </button>

      {asking === 'approve' && (
        <ConfirmDialog
          title={`${actionPhrase(proposal)}?`}
          confirmLabel="Approve fix"
          onConfirm={() => confirm('approve')}
          {...dialog}
        >
          <p>
            Approving runs <code>{proposal.action}</code> on <code>{proposal.target}</code>
            {setting && (
              <>
                {' '}
                with <code>{setting}</code>
              </>
            )}{' '}
            now. The risk is rated {proposal.risk}.
          </p>
        </ConfirmDialog>
      )}

      {asking === 'reject' && (
        <ConfirmDialog title="Reject this fix?" confirmLabel="Reject fix" onConfirm={() => confirm('reject')} {...dialog}>
          <p>
            <code>{proposal.action}</code> on <code>{proposal.target}</code> will not be run.
          </p>
          <label className={styles.reason} htmlFor={reasonId}>
            Why are you rejecting it?
          </label>
          <textarea
            id={reasonId}
            className={styles.text}
            rows={3}
            maxLength={REASON_LIMIT}
            value={reason}
            required
            onChange={(event) => setReason(event.target.value)}
          />
        </ConfirmDialog>
      )}
    </div>
  );
}
