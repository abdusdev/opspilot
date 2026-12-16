import type { IncidentDetail, IncidentStatus, Step } from '../types';

/**
 * Made-up incidents, so the dashboard can be built and shown before the OpsPilot API exists.
 * They follow contracts/scenarios.md (the four faults and a no-fault run) and use every status.
 */

const steps = (...entries: [agent: string, message: string][]): Step[] =>
  entries.map(([agent, message], index) => ({ step_id: index + 1, agent, message }));

type Parts = Partial<Omit<IncidentDetail, 'incident_id' | 'status'>>;

const incident = (incident_id: number, status: IncidentStatus, created_at: string, parts: Parts): IncidentDetail => ({
  incident_id,
  status,
  created_at,
  signal: null,
  ml_hint: null,
  triage: null,
  evidence: [],
  root_cause: null,
  proposal: null,
  approval: null,
  verification: null,
  timeline: [],
  ...parts,
});

/** A signal detected a couple of minutes before the incident was created. */
const signal = (service: string, anomaly_score: number, window_start: string) => ({
  service,
  anomaly_score,
  window_start,
});

const pending = { status: 'pending', by: null, at: null, reason: null } as const;

const approved = (at: string) => ({ status: 'approved', by: 'teammate@example.com', at, reason: null }) as const;

export const SAMPLE_INCIDENTS: IncidentDetail[] = [
  // Slow query, only just detected.
  incident(14, 'detected', '2026-11-26T09:42:00Z', {
    signal: signal('orders', 0.78, '2026-11-26T09:40:00Z'),
    ml_hint: { label: 'slow_query', probability: 0.63 },
  }),

  // Bad deploy, being investigated.
  incident(13, 'investigating', '2026-11-26T08:15:00Z', {
    signal: signal('payments', 0.88, '2026-11-26T08:13:00Z'),
    ml_hint: { label: 'bad_deploy', probability: 0.71 },
    triage: { service: 'payments', severity: 'high', type: 'errors' },
    evidence: [{ id: 'E1', tool: 'get_error_rate', summary: 'Error rate rose from 0% to 29%, almost all status 500' }],
    timeline: steps(
      ['triage', 'payments is failing requests: severity high'],
      ['investigator', 'Checking the error rate of payments'],
      ['investigator', 'Searching payments error logs'],
    ),
  }),

  // Redis latency, waiting for a person. The example in contracts/incident_state.json.
  incident(12, 'awaiting_approval', '2026-11-25T20:16:00Z', {
    signal: signal('payments', 0.91, '2026-11-25T20:14:00Z'),
    ml_hint: { label: 'redis_timeout', probability: 0.84 },
    triage: { service: 'payments', severity: 'high', type: 'latency' },
    evidence: [
      { id: 'E1', tool: 'get_slow_traces', summary: '4.8 s spent in redis GET' },
      { id: 'E2', tool: 'search_logs', summary: "340 x 'Redis timeout' in payments" },
    ],
    root_cause: {
      component: 'redis',
      explanation: 'Redis is slow, so payments, orders and gateway wait on it.',
      evidence_ids: ['E1', 'E2'],
      confidence: 'high',
    },
    proposal: {
      action: 'restart_container',
      target: 'redis',
      reason: 'Runbook: Redis connection issues',
      risk: 'low',
      idempotency_key: 'incident-12:restart_container:redis',
    },
    approval: pending,
    timeline: steps(
      ['triage', 'payments is slow: severity high'],
      ['investigator', 'Checking slow traces for payments'],
      ['investigator', 'Searching payments logs for Redis errors'],
      ['root_cause', 'The time is spent waiting for Redis'],
      ['remediation', 'Proposing to restart the redis container'],
    ),
  }),

  // Small database pool, fix being applied.
  incident(11, 'executing', '2026-11-25T18:03:00Z', {
    signal: signal('orders', 0.86, '2026-11-25T18:01:00Z'),
    ml_hint: { label: 'db_pool_exhaustion', probability: 0.77 },
    triage: { service: 'orders', severity: 'high', type: 'latency' },
    evidence: [
      { id: 'E1', tool: 'get_db_pool', summary: '2 of 2 connections in use, 117 requests waiting' },
      { id: 'E2', tool: 'search_logs', summary: "58 x 'Database pool exhausted' in orders" },
    ],
    root_cause: {
      component: 'orders database pool',
      explanation: 'orders may open only 2 database connections, so checkouts queue for one.',
      evidence_ids: ['E1', 'E2'],
      confidence: 'high',
    },
    proposal: {
      action: 'set_config',
      target: 'orders',
      reason: 'Set DB_POOL_MAX back to 20 (runbook: database pool)',
      risk: 'low',
      idempotency_key: 'incident-11:set_config:orders',
      key: 'DB_POOL_MAX',
      value: '20',
    },
    approval: approved('2026-11-25T18:09:00Z'),
    timeline: steps(
      ['triage', 'orders is slow: severity high'],
      ['investigator', 'Reading the database pool of orders'],
      ['root_cause', 'Requests are waiting for a database connection'],
      ['remediation', 'Proposing DB_POOL_MAX = 20'],
      ['remediation', 'Approved: applying the change'],
    ),
  }),

  // Slow query, fixed.
  incident(10, 'resolved', '2026-11-25T15:30:00Z', {
    signal: signal('orders', 0.81, '2026-11-25T15:28:00Z'),
    ml_hint: { label: 'slow_query', probability: 0.69 },
    triage: { service: 'orders', severity: 'medium', type: 'latency' },
    evidence: [
      { id: 'E1', tool: 'get_slow_traces', summary: '600 ms spent in one Postgres query in orders' },
      { id: 'E2', tool: 'search_logs', summary: "212 x 'Slow query took' in orders" },
    ],
    root_cause: {
      component: 'orders slow query',
      explanation: 'A report query runs during every order and adds about 600 ms.',
      evidence_ids: ['E1', 'E2'],
      confidence: 'high',
    },
    proposal: {
      action: 'set_config',
      target: 'orders',
      reason: 'Set SLOW_QUERY_ENABLED to false (runbook: slow queries)',
      risk: 'low',
      idempotency_key: 'incident-10:set_config:orders',
    },
    approval: approved('2026-11-25T15:36:00Z'),
    verification: { checked_at: '2026-11-25T15:41:00Z', summary: 'orders p95 is back to normal' },
    timeline: steps(
      ['triage', 'orders is slow: severity medium'],
      ['investigator', 'Checking slow traces for orders'],
      ['root_cause', 'One query accounts for the delay'],
      ['remediation', 'Proposing to switch the slow query off'],
      ['remediation', 'Verified: latency is back to normal'],
    ),
  }),

  // Small database pool, and the fix did not help.
  incident(9, 'fix_ineffective', '2026-11-25T12:10:00Z', {
    signal: signal('gateway', 0.74, '2026-11-25T12:08:00Z'),
    ml_hint: { label: 'db_pool_exhaustion', probability: 0.52 },
    triage: { service: 'orders', severity: 'medium', type: 'latency' },
    evidence: [{ id: 'E1', tool: 'get_latency', summary: 'orders p95 rose from 180 ms to 6.4 s' }],
    root_cause: {
      component: 'orders database pool',
      explanation: 'Latency rose in orders. The pool looked busy, but no logs confirmed it.',
      evidence_ids: ['E1'],
      confidence: 'low',
    },
    proposal: {
      action: 'restart_container',
      target: 'orders',
      reason: 'Free any stuck connections',
      risk: 'medium',
      idempotency_key: 'incident-9:restart_container:orders',
    },
    approval: approved('2026-11-25T12:20:00Z'),
    verification: { checked_at: '2026-11-25T12:26:00Z', summary: 'orders p95 is still above 6 s' },
    timeline: steps(
      ['triage', 'gateway and orders are slow: severity medium'],
      ['investigator', 'Comparing latency across services'],
      ['remediation', 'Proposing to restart orders'],
      ['remediation', 'Verified: the restart did not help'],
    ),
  }),

  // Bad deploy, rollback refused by a person.
  incident(8, 'rejected', '2026-11-25T10:47:00Z', {
    signal: signal('payments', 0.83, '2026-11-25T10:45:00Z'),
    ml_hint: { label: 'bad_deploy', probability: 0.66 },
    triage: { service: 'payments', severity: 'high', type: 'errors' },
    evidence: [
      { id: 'E1', tool: 'get_error_rate', summary: 'Error rate rose from 0% to 31%, almost all status 500' },
      { id: 'E2', tool: 'search_logs', summary: "97 x 'Charge failed in payments v2'" },
    ],
    root_cause: {
      component: 'payments release v2',
      explanation: 'Errors began when payments v2 started and every error names that release.',
      evidence_ids: ['E1', 'E2'],
      confidence: 'high',
    },
    proposal: {
      action: 'rollback_service',
      target: 'payments',
      reason: 'Return to v1 (runbook: bad release)',
      risk: 'medium',
      idempotency_key: 'incident-8:rollback_service:payments',
    },
    approval: {
      status: 'rejected',
      by: 'teammate@example.com',
      at: '2026-11-25T10:58:00Z',
      reason: 'We are testing v2 on purpose; leave it running.',
    },
    timeline: steps(
      ['triage', 'payments is failing requests: severity high'],
      ['investigator', 'Searching payments error logs'],
      ['root_cause', 'Errors match the v2 release'],
      ['remediation', 'Proposing to roll payments back'],
    ),
  }),

  // No fault: a person asked, and nothing was wrong.
  incident(7, 'no_incident', '2026-11-24T21:05:00Z', {
    question: 'Why is checkout slow?',
    triage: { service: 'gateway', severity: 'low', type: 'latency' },
    evidence: [
      { id: 'E1', tool: 'get_latency', summary: 'Checkout p95 is 190 ms, the same as 30 minutes ago' },
      { id: 'E2', tool: 'get_error_rate', summary: 'No errors in any service' },
    ],
    timeline: steps(
      ['triage', 'Question received: checking checkout'],
      ['investigator', 'Comparing latency and errors with 30 minutes ago'],
      ['root_cause', 'Nothing is wrong'],
    ),
  }),

  // The investigation could not finish.
  incident(6, 'failed', '2026-11-24T17:22:00Z', {
    signal: signal('orders', 0.69, '2026-11-24T17:20:00Z'),
    ml_hint: { label: 'slow_query', probability: 0.41 },
    timeline: steps(['triage', 'orders looks slow'], ['investigator', 'Could not reach the trace store']),
  }),
];
