import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type Redis from 'ioredis';
import { timedRedis } from '../redis/redis-metrics';
import { REDIS, redisTimeoutMs } from '../redis/redis.module';
import { Release, RELEASE } from '../release';
import type { ChargeDto } from './charge.dto';

/** The simulated card declines anything above this. No real money or card is ever involved. */
export const CARD_LIMIT_CENTS = 100_000;

/** How long a charge is remembered, so a repeated request is recognised. */
const REMEMBER_SECONDS = 24 * 60 * 60;

export interface Charge {
  chargeId: string;
  orderId: number;
  amountCents: number;
  status: 'succeeded' | 'declined';
  reason?: string;
}

function decide({ orderId, amountCents }: ChargeDto): Charge {
  const declined = amountCents > CARD_LIMIT_CENTS;
  return {
    chargeId: `ch_${randomUUID()}`,
    orderId,
    amountCents,
    status: declined ? 'declined' : 'succeeded',
    ...(declined && { reason: 'The amount is over the $1,000 limit of the simulated card.' }),
  };
}

@Injectable()
export class ChargesService {
  private readonly logger = new Logger('Charges');

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(RELEASE) private readonly release: Release,
  ) {}

  async charge(request: ChargeDto): Promise<Charge> {
    this.failIfBadRelease(request.orderId);
    const charge = decide(request);
    const earlier = await this.record(request.idempotencyKey, charge);

    if (!earlier) {
      this.logger.log(`Charge ${charge.chargeId} for order ${charge.orderId} ${charge.status}`);
      return charge;
    }
    if (earlier.orderId !== request.orderId || earlier.amountCents !== request.amountCents) {
      throw new UnprocessableEntityException('This idempotency key was already used for a different charge.');
    }
    this.logger.log(`Charge ${earlier.chargeId} for order ${earlier.orderId} requested again, not charged twice`);
    return earlier;
  }

  /** The bug in the bad release. It fails before anything is recorded, so nothing is charged. */
  private failIfBadRelease(orderId: number): void {
    const { version, failureRate, random } = this.release;
    if (random() >= failureRate) return;
    this.logger.error(`Charge failed in payments ${version}: unreadable card processor response for order ${orderId}`);
    throw new InternalServerErrorException('The charge could not be completed.');
  }

  /**
   * The charge only happens by being recorded here, and one atomic command records it only if the key is new.
   * Returns the charge already stored under the key, or null if this one was stored.
   * Without Redis nothing is charged.
   */
  private async record(idempotencyKey: string, charge: Charge): Promise<Charge | null> {
    try {
      const earlier = await timedRedis('set', () =>
        this.redis.set(`charge:${idempotencyKey}`, JSON.stringify(charge), 'EX', REMEMBER_SECONDS, 'NX', 'GET'),
      );
      return earlier ? (JSON.parse(earlier) as Charge) : null;
    } catch (error) {
      const message = (error as Error).message;
      this.logger.error(
        message === 'Command timed out'
          ? `Redis timeout after ${redisTimeoutMs()} ms while charging order ${charge.orderId}`
          : `Redis error while charging order ${charge.orderId}: ${message}`,
      );
      throw new ServiceUnavailableException('Payments are unavailable right now. Try again.');
    }
  }
}
