import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from './configure-app';
import { JsonLogger } from './json-logger';
import { MetricsController } from './metrics';

@Controller('things')
class ThingsController {
  @Get(':id')
  find(@Param('id') id: string) {
    if (id === '0') throw new NotFoundException();
    return { id };
  }
}

describe('GET /metrics', () => {
  it('reports request latency by route pattern and status', async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [ThingsController, MetricsController] }).compile();
    const app = moduleRef.createNestApplication();
    configureApp(app, new JsonLogger('test', () => undefined));
    await app.init();
    const server = app.getHttpServer();
    await request(server).get('/things/1').expect(200);
    await request(server).get('/things/2').expect(200);
    await request(server).get('/things/0').expect(404);
    await request(server).get('/nowhere/at/all').expect(404);

    const { text } = await request(server).get('/metrics').expect(200).expect('content-type', /text\/plain/);
    const count = (route: string, status: number) =>
      new RegExp(`http_request_duration_seconds_count\\{method="GET",route="${route}",status="${status}"\\} (\\d+)`).exec(
        text,
      )?.[1];
    expect(count('/things/:id', 200)).toBe('2');
    expect(count('/things/:id', 404)).toBe('1');
    expect(count('unmatched', 404)).toBe('1');
    expect(text).not.toContain('/things/1');
    expect(text).toContain('process_cpu_seconds_total');
    await app.close();
  });
});
