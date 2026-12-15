import { ConflictException, Injectable, Logger, MessageEvent, NotFoundException } from '@nestjs/common';
import { from, merge, Observable, Subject } from 'rxjs';
import { distinct, filter, map, mergeMap } from 'rxjs/operators';
import { Ai } from './ai';
import { Database } from './db';
import type { CreateIncidentDto, EvidenceDto, FindingsDto, ProposalDto, ResultDto, StepDto } from './dto';
import { BEFORE_PROPOSAL, OPEN, RESULT_FROM, Status, statusAfterProposal } from './status';

interface Step {
  step_id: number;
  agent: string;
  message: string;
}

/** An incident with its evidence, E2 before E10. */
const INCIDENT = `
SELECT i.*, COALESCE(
  (SELECT json_agg(json_build_object('id', e.id, 'tool', e.tool, 'summary', e.summary) ORDER BY length(e.id), e.id)
   FROM evidence e WHERE e.incident_id = i.incident_id), '[]') AS evidence
FROM incidents i`;

@Injectable()
export class IncidentsService {
  private readonly logger = new Logger('Incidents');
  private readonly newSteps = new Subject<Step & { incident_id: number }>();

  constructor(
    private readonly db: Database,
    private readonly ai: Ai,
  ) {}

  list() {
    return this.db.query(`${INCIDENT} ORDER BY i.incident_id DESC`);
  }

  async detail(id: number) {
    const [incident] = await this.db.query(`${INCIDENT} WHERE i.incident_id = $1`, [id]);
    if (!incident) throw new NotFoundException('No such incident.');
    return { ...incident, timeline: await this.steps(id, 0) };
  }

  /** The steps already saved after `lastId`, then new ones as they arrive. */
  stream(id: number, lastId: number): Observable<MessageEvent> {
    const saved = from(this.steps(id, lastId)).pipe(mergeMap((steps) => steps));
    const live = this.newSteps.pipe(
      filter((step) => step.incident_id === id),
      map(({ step_id, agent, message }) => ({ step_id, agent, message })),
    );
    // A step saved while the old ones are being read can arrive twice. Once is enough.
    return merge(saved, live).pipe(
      distinct((step) => step.step_id),
      map((step) => ({ data: step, id: String(step.step_id) })),
    );
  }

  async create(body: CreateIncidentDto) {
    const [row] = await this.db.query<{ incident_id: number }>(
      `INSERT INTO incidents (status, signal, ml_hint) VALUES ('detected', $1, $2) RETURNING incident_id`,
      [body.signal, body.ml_hint],
    );
    return { incident_id: row.incident_id, status: 'detected' };
  }

  /** A person's question starts an investigation, so there is no signal. */
  async ask(question: string) {
    const [row] = await this.db.query<{ incident_id: number }>(
      `INSERT INTO incidents (status, question) VALUES ('detected', $1) RETURNING incident_id`,
      [question],
    );
    await this.tellAi(row.incident_id, this.ai.investigate(row.incident_id, question));
    return { incident_id: row.incident_id };
  }

  async addStep(id: number, { agent, message }: StepDto) {
    await this.move(id, OPEN, `status = CASE WHEN status = 'detected' THEN 'investigating' ELSE status END`);
    const [step] = await this.db.query<Step & { incident_id: number }>(
      `INSERT INTO incident_steps (incident_id, agent, message) VALUES ($1, $2, $3) RETURNING *`,
      [id, agent, message],
    );
    this.newSteps.next(step);
    return { step_id: step.step_id };
  }

  async addEvidence(id: number, body: EvidenceDto) {
    await this.move(id, OPEN, 'status = status');
    await this.db.query(
      `INSERT INTO evidence (incident_id, id, tool, summary) VALUES ($1, $2, $3, $4)
       ON CONFLICT (incident_id, id) DO UPDATE SET tool = $3, summary = $4`,
      [id, body.id, body.tool, body.summary],
    );
    return { id: body.id };
  }

  async saveFindings(id: number, body: FindingsDto) {
    await this.move(id, OPEN, 'triage = COALESCE($3, triage), root_cause = COALESCE($4, root_cause)', [
      body.triage ?? null,
      body.root_cause ?? null,
    ]);
    return { incident_id: id };
  }

  async propose(id: number, proposal: ProposalDto) {
    const status = statusAfterProposal(proposal.action);
    const approval = status === 'awaiting_approval' ? { status: 'pending', by: null, at: null, reason: null } : null;
    await this.move(id, BEFORE_PROPOSAL, 'proposal = $3, status = $4, approval = $5', [proposal, status, approval]);
    return { incident_id: id, status };
  }

  async report(id: number, { status, verification }: ResultDto) {
    await this.move(id, RESULT_FROM[status], 'status = $3, verification = $4', [status, verification ?? null]);
    return { incident_id: id, status };
  }

  /** Saves a person's decision, then tells the AI. */
  async decide(id: number, decision: 'approved' | 'rejected', by: string, reason: string | null) {
    const at = new Date().toISOString();
    const status: Status = decision === 'approved' ? 'executing' : 'rejected';
    // One statement, so the incident never says "executing" without the approval that actions-mcp looks for.
    const [row] = await this.db.query<{ idempotency_key: string }>(
      `WITH decided AS (
         UPDATE incidents SET status = $2, approval = $3 WHERE incident_id = $1 AND status = 'awaiting_approval'
         RETURNING proposal
       ), saved AS (
         INSERT INTO actions_audit (idempotency_key, decision, action, target, key, value)
         SELECT proposal->>'idempotency_key', $4, proposal->>'action', proposal->>'target',
                proposal->>'key', proposal->>'value' FROM decided
       )
       SELECT proposal->>'idempotency_key' AS idempotency_key FROM decided`,
      [id, status, { status: decision, by, at, reason }, decision],
    );
    if (!row) await this.refuse(id);
    const message = { decision, by, at, reason, idempotency_key: row.idempotency_key };
    await this.tellAi(id, this.ai.decide(id, message));
    return { incident_id: id };
  }

  private steps(id: number, after: number) {
    return this.db.query<Step>(
      `SELECT step_id, agent, message FROM incident_steps WHERE incident_id = $1 AND step_id > $2 ORDER BY step_id`,
      [id, after],
    );
  }

  /** Changes an incident only if its status allows it. In `set`, the values are $3 and up. */
  private async move(id: number, allowed: Status[], set: string, values: unknown[] = []): Promise<void> {
    const rows = await this.db.query(
      `UPDATE incidents SET ${set} WHERE incident_id = $1 AND status = ANY($2) RETURNING incident_id`,
      [id, allowed, ...values],
    );
    if (rows.length === 0) await this.refuse(id);
  }

  /** Nothing was changed: say whether the incident is missing or in the wrong status. */
  private async refuse(id: number): Promise<never> {
    const [incident] = await this.db.query<{ status: string }>(
      'SELECT status FROM incidents WHERE incident_id = $1',
      [id],
    );
    if (!incident) throw new NotFoundException('No such incident.');
    throw new ConflictException(`This cannot be done while the incident is ${incident.status}.`);
  }

  /** An incident must not wait for ever on an AI service that never got the message. */
  private async tellAi(id: number, call: Promise<void>): Promise<void> {
    try {
      await call;
    } catch (error) {
      this.logger.error(`Incident ${id}: ${error instanceof Error ? error.message : error}`);
      const verification = {
        checked_at: new Date().toISOString(),
        summary: 'The AI service could not be reached, so nothing was run.',
      };
      await this.move(id, OPEN, 'status = $3, verification = $4', ['failed', verification]);
    }
  }
}
