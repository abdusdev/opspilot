import { actionPhrase, approvalText, settingText } from '@/lib/proposal';
import { Decision } from './decision';
import { words } from '@/lib/status';
import type { IncidentDetail } from '@/lib/types';
import styles from './fix-section.module.css';
import { Stage, type StageState } from './stage';

/** What would be changed. Nothing happens until a person approves it. */
interface Props {
  incident: IncidentDetail;
  state: StageState;
  onDecided: () => void;
}

export function FixSection({ incident, state, onDecided }: Props) {
  const { proposal, approval, status } = incident;

  if (!proposal) {
    return (
      <Stage id="proposed-fix" title="Proposed fix" state={state} gate>
        <p className="muted">
          {status === 'no_incident' ? 'There is nothing to fix.' : state === 'skipped' ? 'No fix was proposed.' : 'No fix proposed yet.'}
        </p>
      </Stage>
    );
  }

  const waiting = status === 'awaiting_approval';
  const setting = settingText(proposal);
  return (
    <Stage id="proposed-fix" title="Proposed fix" state={state} gate>
      <div className={waiting ? styles.waiting : styles.settled}>
        <p className={styles.action}>{actionPhrase(proposal)}</p>
        <dl className="facts">
          <dt>Action</dt>
          <dd>
            <code>{proposal.action}</code>
          </dd>
          <dt>Target</dt>
          <dd>
            <code>{proposal.target}</code>
          </dd>
          {setting && (
            <>
              <dt>Setting</dt>
              <dd>
                <code>{setting}</code>
              </dd>
            </>
          )}
          <dt>Reason</dt>
          <dd>{proposal.reason}</dd>
          <dt>Risk</dt>
          <dd>{words(proposal.risk)}</dd>
          <dt>Approval</dt>
          <dd>{approvalText(approval, status)}</dd>
          {approval?.status === 'rejected' && (
            <>
              <dt>Why rejected</dt>
              <dd>{approval.reason ?? 'No reason was recorded.'}</dd>
            </>
          )}
        </dl>
        {waiting && (!approval || approval.status === 'pending') && (
          <Decision id={incident.incident_id} proposal={proposal} onDecided={onDecided} />
        )}
      </div>
    </Stage>
  );
}
