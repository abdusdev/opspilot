import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INCIDENT_STATUSES, type Incident } from './types';

const contract = (name: string) => readFileSync(new URL(`../../../contracts/${name}`, import.meta.url), 'utf8');

describe('the contract', () => {
  it('lists the same statuses, in the same order', () => {
    const sentence = contract('README.md').match(/Incident statuses, in order:([\s\S]*)$/)?.[1] ?? '';
    expect([...sentence.matchAll(/`([a-z_]+)`/g)].map((match) => match[1])).toEqual([...INCIDENT_STATUSES]);
  });

  it('has an example with exactly the fields of an Incident', () => {
    const fields: Record<keyof Incident, true> = {
      incident_id: true,
      status: true,
      signal: true,
      ml_hint: true,
      triage: true,
      evidence: true,
      root_cause: true,
      proposal: true,
      approval: true,
      verification: true,
    };
    expect(Object.keys(JSON.parse(contract('incident_state.json'))).sort()).toEqual(Object.keys(fields).sort());
  });
});
