import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './app.module';

describe('gateway', () => {
  it('boots and reports itself healthy', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();
    await request(app.getHttpServer()).get('/health').expect(200, { status: 'ok', checks: {} });
    await app.close();
  });
});
