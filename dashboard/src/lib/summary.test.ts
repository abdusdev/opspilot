import { describe, expect, it } from 'vitest';
import { parseRecord } from './parse';
import { hintText, titleOf } from './summary';

const incident = (parts: object) => parseRecord({ incident_id: 5, status: 'detected', ...parts })!;
const signal = { service: 'orders', anomaly_score: 0.8, window_start: '2026-11-26T09:40:00Z' };

describe('the headline', () => {
  it('uses triage, then the question, then the service, then the number', () => {
    const triage = { service: 'payments', severity: 'high', type: 'latency' };
    expect(titleOf(incident({ triage, signal }))).toBe('Latency in payments');
    expect(titleOf(incident({ question: 'Why is checkout slow?', signal }))).toBe('Why is checkout slow?');
    expect(titleOf(incident({ signal }))).toBe('Something unusual in orders');
    expect(titleOf(incident({}))).toBe('Incident 5');
  });
});

describe('the classifier’s hint', () => {
  it('gives its probability as a percentage', () => {
    expect(hintText({ label: 'redis_timeout', probability: 0.84 })).toBe('Redis timeout, 84% likely');
  });
});
