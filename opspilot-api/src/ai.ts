import { Injectable } from '@nestjs/common';

/** The two calls from the API to the Python AI (contracts/api_endpoints.md). */
@Injectable()
export class Ai {
  private readonly url = (process.env.AI_URL ?? 'http://127.0.0.1:8000').replace(/\/+$/, '');

  investigate(incidentId: number, question: string): Promise<void> {
    return this.post('/investigations', { incident_id: incidentId, question });
  }

  decide(incidentId: number, decision: object): Promise<void> {
    return this.post(`/incidents/${incidentId}/decision`, decision);
  }

  private async post(path: string, body: object): Promise<void> {
    const response = await fetch(`${this.url}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`The AI service answered ${response.status} to ${path}`);
  }
}
