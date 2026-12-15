import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { Ai } from './ai';
import { Database } from './db';
import type { ProposalDto } from './dto';
import { IncidentsService } from './incidents.service';
import { BEFORE_PROPOSAL } from './status';

/** Answers each query with the next prepared list of rows, and remembers what was asked. */
class FakeDb {
  calls: { text: string; values: unknown[] }[] = [];
  constructor(private readonly answers: unknown[][] = []) {}
  async query(text: string, values: unknown[] = []) {
    this.calls.push({ text, values });
    return this.answers.shift() ?? [];
  }
}

// The service logs when it cannot reach the AI; the tests expect that.
beforeAll(() => jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined));

function setup(answers: unknown[][] = []) {
  const db = new FakeDb(answers);
  const ai = { investigate: jest.fn(async () => undefined), decide: jest.fn(async () => undefined) };
  const service = new IncidentsService(db as unknown as Database, ai as unknown as Ai);
  return { db, ai, service };
}

const proposal = (action: string): ProposalDto =>
  ({ action, target: 'redis', reason: 'r', risk: 'low', idempotency_key: 'k' }) as ProposalDto;

describe('approving and rejecting', () => {
  it('saves an approval, then tells the AI which fix was approved', async () => {
    const { db, ai, service } = setup([[{ idempotency_key: 'incident-1:restart_container:redis' }]]);
    await expect(service.decide(1, 'approved', 'a@example.com', null)).resolves.toEqual({ incident_id: 1 });
    expect(db.calls[0].values[1]).toBe('executing');
    expect(ai.decide).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ decision: 'approved', by: 'a@example.com', reason: null, idempotency_key: 'incident-1:restart_container:redis' }),
    );
  });

  it('saves a rejection with its reason', async () => {
    const { db, ai, service } = setup([[{ idempotency_key: 'k' }]]);
    await service.decide(1, 'rejected', 'a@example.com', 'not now');
    expect(db.calls[0].values[1]).toBe('rejected');
    expect(ai.decide).toHaveBeenCalledWith(1, expect.objectContaining({ decision: 'rejected', reason: 'not now' }));
  });

  it('answers 409 when the incident is not waiting for a decision, and tells the AI nothing', async () => {
    const { ai, service } = setup([[], [{ status: 'resolved' }]]);
    await expect(service.decide(1, 'approved', 'a@example.com', null)).rejects.toBeInstanceOf(ConflictException);
    expect(ai.decide).not.toHaveBeenCalled();
  });

  it('answers 404 when there is no such incident', async () => {
    const { service } = setup([[], []]);
    await expect(service.decide(9, 'approved', 'a@example.com', null)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('marks the incident failed when the AI cannot be told, so it does not wait for ever', async () => {
    const { db, ai, service } = setup([[{ idempotency_key: 'k' }], [{ incident_id: 1 }]]);
    ai.decide.mockRejectedValue(new Error('connection refused'));
    await expect(service.decide(1, 'approved', 'a@example.com', null)).resolves.toEqual({ incident_id: 1 });
    const last = db.calls[db.calls.length - 1];
    expect(last.text).toContain('UPDATE incidents');
    expect(last.values).toContain('failed');
  });
});

describe('proposals and results', () => {
  it('waits for approval after a proposal, with a pending approval', async () => {
    const { db, service } = setup([[{ incident_id: 1 }]]);
    await expect(service.propose(1, proposal('restart_container'))).resolves.toEqual({ incident_id: 1, status: 'awaiting_approval' });
    expect(db.calls[0].values[1]).toEqual(BEFORE_PROPOSAL);
    expect(db.calls[0].values[4]).toEqual({ status: 'pending', by: null, at: null, reason: null });
  });

  it('fails the incident when there is no safe fix, because there is nothing to approve', async () => {
    const { db, service } = setup([[{ incident_id: 1 }]]);
    await expect(service.propose(1, proposal('none'))).resolves.toEqual({ incident_id: 1, status: 'failed' });
    expect(db.calls[0].values[4]).toBeNull();
  });

  it('accepts "resolved" only for a fix that was run', async () => {
    const { db, service } = setup([[], [{ status: 'investigating' }]]);
    await expect(service.report(1, { status: 'resolved' })).rejects.toBeInstanceOf(ConflictException);
    expect(db.calls[0].values[1]).toEqual(['executing']);
  });
});

describe('asking a question', () => {
  it('starts an investigation', async () => {
    const { ai, service } = setup([[{ incident_id: 5 }]]);
    await expect(service.ask('Why is checkout slow?')).resolves.toEqual({ incident_id: 5 });
    expect(ai.investigate).toHaveBeenCalledWith(5, 'Why is checkout slow?');
  });

  it('marks the incident failed when the AI is down', async () => {
    const { db, ai, service } = setup([[{ incident_id: 5 }], [{ incident_id: 5 }]]);
    ai.investigate.mockRejectedValue(new Error('connection refused'));
    await expect(service.ask('Is anything wrong?')).resolves.toEqual({ incident_id: 5 });
    expect(db.calls[db.calls.length - 1].values).toContain('failed');
  });
});

describe('the stream of steps', () => {
  const saved = [
    { step_id: 1, agent: 'triage', message: 'a' },
    { step_id: 2, agent: 'investigator', message: 'b' },
  ];

  it('sends the saved steps, then new ones, each once', async () => {
    const { service } = setup([saved]);
    const seen: number[] = [];
    const subscription = service.stream(1, 0).subscribe((event) => seen.push((event.data as { step_id: number }).step_id));
    // Step 2 is announced while the saved steps are still being read, so it arrives twice.
    (service as unknown as { newSteps: { next(step: object): void } }).newSteps.next({ ...saved[1], incident_id: 1 });
    (service as unknown as { newSteps: { next(step: object): void } }).newSteps.next({ step_id: 3, agent: 'root_cause', message: 'c', incident_id: 1 });
    // Another incident's step must not be sent.
    (service as unknown as { newSteps: { next(step: object): void } }).newSteps.next({ step_id: 4, agent: 'x', message: 'y', incident_id: 2 });
    await new Promise((resolve) => setImmediate(resolve));
    subscription.unsubscribe();
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });

  it('asks only for the steps after the one the browser already has', async () => {
    const { db, service } = setup([[]]);
    service.stream(1, 5).subscribe().unsubscribe();
    await new Promise((resolve) => setImmediate(resolve));
    expect(db.calls[0].values).toEqual([1, 5]);
  });
});
