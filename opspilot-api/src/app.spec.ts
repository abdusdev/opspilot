import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import { Ai } from './ai';
import { AppModule, configureApp } from './app.module';
import { DashboardGuard } from './auth';
import { Database } from './db';

const SECRET = 'a-test-secret-that-is-long-enough-1234';
const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

function token(secret = SECRET): string {
  const claims = { sub: 'a@example.com', aud: 'opspilot-api', exp: Math.floor(Date.now() / 1000) + 60 };
  const data = `${part({ alg: 'HS256' })}.${part(claims)}`;
  return `${data}.${createHmac('sha256', secret).update(data).digest('base64url')}`;
}

describe('the API with its real routes and a fake database', () => {
  const bearer = () => ({ authorization: `Bearer ${token()}` });
  const json = { 'content-type': 'application/json' };

  async function start(query = jest.fn<Promise<unknown[]>, unknown[]>(async () => [])) {
    process.env.DASHBOARD_API_SECRET = SECRET;
    const ai = { investigate: jest.fn(async () => undefined), decide: jest.fn(async () => undefined) };
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Database)
      .useValue({ query })
      .overrideProvider(Ai)
      .useValue(ai)
      .compile();
    const app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    return { app, http: request(app.getHttpServer()), query, ai };
  }

  it('is healthy when the database answers', async () => {
    const { app, http } = await start();
    await http.get('/health').expect(200, { status: 'ok' });
    await app.close();
  });

  it('is not healthy when the database cannot be reached', async () => {
    const { app, http } = await start(jest.fn().mockRejectedValue(new Error('refused')));
    await http.get('/health').expect(503);
    await app.close();
  });

  it('turns a dashboard call without a token away, before touching the database', async () => {
    const { app, http, query } = await start();
    await http.get('/api/incidents').expect(401);
    expect(query).not.toHaveBeenCalled();
    await app.close();
  });

  it('lists incidents for a signed-in dashboard', async () => {
    const { app, http } = await start(jest.fn(async () => [{ incident_id: 1, status: 'detected' }]));
    await http.get('/api/incidents').set(bearer()).expect(200, [{ incident_id: 1, status: 'detected' }]);
    await app.close();
  });

  it('answers an id no incident can have with 404, and a non-number with 400', async () => {
    const { app, http, query } = await start();
    await http.get('/api/incidents/99999999999').set(bearer()).expect(404);
    await http.get('/api/incidents/0').set(bearer()).expect(404);
    await http.get('/api/incidents/abc').set(bearer()).expect(400);
    expect(query).not.toHaveBeenCalled();
    await app.close();
  });

  it('starts an investigation from a question', async () => {
    const { app, http, ai } = await start(jest.fn(async () => [{ incident_id: 7 }]));
    await http.post('/api/ask').set(bearer()).set(json).send({ question: 'Why is checkout slow?' }).expect(202, { incident_id: 7 });
    expect(ai.investigate).toHaveBeenCalledWith(7, 'Why is checkout slow?');
    await app.close();
  });

  it.each([
    ['an empty question', '/api/ask', { question: '' }],
    ['a question over 500 characters', '/api/ask', { question: 'a'.repeat(501) }],
    ['a rejection without a reason', '/api/incidents/1/reject', {}],
  ])('refuses %s with 400', async (_, path, body) => {
    const { app, http, query } = await start();
    await http.post(path).set(bearer()).set(json).send(body).expect(400);
    expect(query).not.toHaveBeenCalled();
    await app.close();
  });

  it('wants a key and a value only when the fix is set_config', async () => {
    const { app, http } = await start(jest.fn(async () => [{ incident_id: 1 }]));
    const proposal = { action: 'set_config', target: 'orders', reason: 'r', risk: 'low', idempotency_key: 'k' };
    await http.put('/internal/incidents/1/proposal').set(json).send(proposal).expect(400);
    await http.put('/internal/incidents/1/proposal').set(json).send({ ...proposal, key: 'DB_POOL_MAX', value: '20' }).expect(200);
    await http.put('/internal/incidents/1/proposal').set(json).send({ ...proposal, action: 'restart_container', target: 'redis' }).expect(200);
    await app.close();
  });

  it('refuses a result with a status that is not one of the four', async () => {
    const { app, http } = await start();
    await http.put('/internal/incidents/1/result').set(json).send({ status: 'fixed' }).expect(400);
    await app.close();
  });
});

describe('DashboardGuard', () => {
  const run = (header?: string) => {
    const request: { headers: Record<string, string>; user?: string } = { headers: header ? { authorization: header } : {} };
    const context = { switchToHttp: () => ({ getRequest: () => request }) } as ExecutionContext;
    return { request, result: () => new DashboardGuard().canActivate(context) };
  };

  afterEach(() => delete process.env.DASHBOARD_API_SECRET);

  it('lets in a good token and notes the email', () => {
    process.env.DASHBOARD_API_SECRET = SECRET;
    const { request, result } = run(`Bearer ${token()}`);
    expect(result()).toBe(true);
    expect(request.user).toBe('a@example.com');
  });

  it('refuses everything while the secret is not set', () => {
    expect(run(`Bearer ${token()}`).result).toThrow(UnauthorizedException);
  });

  it('refuses everything while the secret is too short to be safe', () => {
    process.env.DASHBOARD_API_SECRET = 'short';
    expect(run(`Bearer ${token('short')}`).result).toThrow(UnauthorizedException);
  });

  it('refuses a call with no token', () => {
    process.env.DASHBOARD_API_SECRET = SECRET;
    expect(run().result).toThrow(UnauthorizedException);
  });
});
