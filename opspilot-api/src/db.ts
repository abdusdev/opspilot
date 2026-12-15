import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool, type QueryResultRow } from 'pg';

/** Column names follow contracts/incident_state.json. */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS incidents (
  incident_id serial PRIMARY KEY,
  status text NOT NULL,
  signal jsonb,
  ml_hint jsonb,
  triage jsonb,
  root_cause jsonb,
  proposal jsonb,
  approval jsonb,
  verification jsonb,
  question text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS incident_steps (
  step_id serial PRIMARY KEY,
  incident_id integer NOT NULL REFERENCES incidents,
  agent text NOT NULL,
  message text NOT NULL
);
CREATE TABLE IF NOT EXISTS evidence (
  incident_id integer NOT NULL REFERENCES incidents,
  id text NOT NULL,
  tool text NOT NULL,
  summary text NOT NULL,
  PRIMARY KEY (incident_id, id)
);
-- The API adds the approval lines; actions-mcp adds a line for every call.
CREATE TABLE IF NOT EXISTS actions_audit (
  audit_id serial PRIMARY KEY,
  idempotency_key text,
  decision text,
  action text,
  target text,
  key text,
  value text,
  tool text,
  arguments jsonb,
  outcome text,
  detail text,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
`;

@Injectable()
export class Database implements OnModuleInit, OnModuleDestroy {
  private readonly pool = new Pool({ connectionString: process.env.OPSPILOT_DB_URL });

  async onModuleInit(): Promise<void> {
    if (!process.env.OPSPILOT_DB_URL) throw new Error('OPSPILOT_DB_URL is not set.');
    await this.pool.query(SCHEMA);
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  async query<Row extends QueryResultRow>(text: string, values: unknown[] = []): Promise<Row[]> {
    return (await this.pool.query<Row>(text, values)).rows;
  }
}
