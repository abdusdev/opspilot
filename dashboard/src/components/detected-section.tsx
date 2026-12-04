import { formatTime } from '@/lib/format';
import { serviceOf, severityOf } from '@/lib/incident';
import { words } from '@/lib/status';
import { hintText } from '@/lib/summary';
import type { IncidentDetail } from '@/lib/types';
import { SeverityBadge } from './badges';
import { Stage } from './stage';

/** How the incident began, and what triage made of it. */
export function DetectedSection({ incident }: { incident: IncidentDetail }) {
  const { signal, ml_hint: hint, triage, question } = incident;
  const service = serviceOf(incident);
  const severity = severityOf(incident);

  return (
    <Stage title={question ? 'The question' : 'What was detected'} state="done">
      {question && <p>“{question}”</p>}
      <dl className="facts">
        <dt>Service</dt>
        <dd>{service ?? 'Not known yet'}</dd>
        <dt>Severity</dt>
        <dd>{severity ? <SeverityBadge severity={severity} /> : 'Not rated yet'}</dd>
        <dt>Type</dt>
        <dd>{triage?.type ? words(triage.type) : 'Not classified yet'}</dd>
        <dt>Detection signal</dt>
        <dd>
          {signal
            ? `Anomaly score ${signal.anomaly_score.toFixed(2)} in ${signal.service}, from ${formatTime(signal.window_start)}`
            : 'None. A person started this investigation.'}
        </dd>
        <dt>Classifier’s hint</dt>
        <dd>{hint ? hintText(hint) : 'None'}</dd>
      </dl>
    </Stage>
  );
}
