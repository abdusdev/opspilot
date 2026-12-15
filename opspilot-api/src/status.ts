/** The statuses of contracts/README.md, and which call may move an incident where. */
export type Status =
  | 'detected'
  | 'investigating'
  | 'awaiting_approval'
  | 'executing'
  | 'resolved'
  | 'fix_ineffective'
  | 'rejected'
  | 'no_incident'
  | 'failed';

/** Not finished yet, so agents may still add to it. */
export const OPEN: Status[] = ['detected', 'investigating', 'awaiting_approval', 'executing'];

/** A fix can only be proposed before anyone has been asked to approve one. */
export const BEFORE_PROPOSAL: Status[] = ['detected', 'investigating'];

/** The statuses each reported result may follow. Only something that was run can have worked or not. */
export const RESULT_FROM: Record<'resolved' | 'fix_ineffective' | 'no_incident' | 'failed', Status[]> = {
  resolved: ['executing'],
  fix_ineffective: ['executing'],
  no_incident: BEFORE_PROPOSAL,
  failed: OPEN,
};

/** "none" means there is no safe fix, so there is nothing to approve. */
export function statusAfterProposal(action: string): Status {
  return action === 'none' ? 'failed' : 'awaiting_approval';
}
