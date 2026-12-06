import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Logger } from '@nestjs/common';
import { PaymentsClient } from './payments.client';

describe('PaymentsClient', () => {
  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => delete process.env.PAYMENTS_URL);

  async function chargeAgainst(status: number, body: string) {
    const server = createServer((_req, res) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(body);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    process.env.PAYMENTS_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      return await new PaymentsClient().charge(1, 100, 'key-12345678');
    } finally {
      server.closeAllConnections();
      server.close();
    }
  }

  it('reads a successful and a declined charge', async () => {
    await expect(chargeAgainst(201, '{"status":"succeeded"}')).resolves.toEqual({ outcome: 'succeeded' });
    await expect(chargeAgainst(201, '{"status":"declined","reason":"No."}')).resolves.toEqual({
      outcome: 'declined',
      reason: 'No.',
    });
  });

  it('treats errors and unreadable answers as unavailable', async () => {
    await expect(chargeAgainst(503, '{}')).resolves.toEqual({ outcome: 'unavailable' });
    await expect(chargeAgainst(201, 'not json')).resolves.toEqual({ outcome: 'unavailable' });
    await expect(chargeAgainst(201, '{"status":"???"}')).resolves.toEqual({ outcome: 'unavailable' });
  });

  it('treats a service that is not there as unavailable', async () => {
    process.env.PAYMENTS_URL = 'http://127.0.0.1:1';
    await expect(new PaymentsClient().charge(1, 100, 'key-12345678')).resolves.toEqual({ outcome: 'unavailable' });
  });
});
