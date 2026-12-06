import { Controller, Get, INestApplication, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from './configure-app';
import { JsonLogger } from './json-logger';

@Controller()
class ProbeController {
  @Get('ok')
  ok() {
    return { ok: true };
  }

  @Get('missing')
  missing() {
    throw new NotFoundException('No such thing');
  }

  @Get('boom')
  boom() {
    throw new Error('database exploded');
  }
}

describe('logging', () => {
  let app: INestApplication;
  let lines: Record<string, unknown>[];

  beforeEach(async () => {
    lines = [];
    const logger = new JsonLogger('test-service', (line) => lines.push(JSON.parse(line)));
    const moduleRef = await Test.createTestingModule({ controllers: [ProbeController] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, logger);
    await app.init();
    lines.length = 0;
  });

  afterEach(() => app.close());

  const requestLine = () => lines.find((line) => 'status' in line)!;

  it('writes the required fields for each request', async () => {
    await request(app.getHttpServer()).get('/ok').expect(200);
    expect(requestLine()).toMatchObject({ level: 'info', service: 'test-service', message: 'GET /ok 200' });
    expect(requestLine().timestamp).toEqual(expect.any(String));
    expect(requestLine().trace_id).toMatch(/^[0-9a-f]{32}$/);
  });

  it('leaves query strings and headers out of the log', async () => {
    await request(app.getHttpServer())
      .get('/ok?code=very-secret')
      .set('Authorization', 'Bearer also-secret')
      .expect(200);
    expect(JSON.stringify(lines)).not.toMatch(/secret/);
  });

  it('logs a client error as a warning', async () => {
    await request(app.getHttpServer()).get('/missing').expect(404);
    expect(requestLine()).toMatchObject({ level: 'warn', status: 404 });
  });

  it('logs the cause of a server error but does not return it', async () => {
    const response = await request(app.getHttpServer()).get('/boom').expect(500);
    expect(response.body).toEqual({ message: 'Something went wrong.' });
    expect(lines).toContainEqual(
      expect.objectContaining({ level: 'error', message: 'Unhandled error: database exploded' }),
    );
  });

  it('drops fields that look like secrets', () => {
    const written: string[] = [];
    new JsonLogger('s', (line) => written.push(line)).log({ message: 'hi', access_token: 'abc', user_id: 1 });
    expect(JSON.parse(written[0])).toMatchObject({ message: 'hi', user_id: 1 });
    expect(written[0]).not.toContain('abc');
  });
});
