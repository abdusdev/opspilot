import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { ChargeDto } from './charge.dto';

/** The simulated card declines anything above this. No real money or card is ever involved. */
export const CARD_LIMIT_CENTS = 100_000;

export interface Charge {
  chargeId: string;
  orderId: number;
  amountCents: number;
  status: 'succeeded' | 'declined';
  reason?: string;
}

@Injectable()
export class ChargesService {
  private readonly logger = new Logger('Charges');

  async charge({ orderId, amountCents }: ChargeDto): Promise<Charge> {
    const declined = amountCents > CARD_LIMIT_CENTS;
    const charge: Charge = {
      chargeId: `ch_${randomUUID()}`,
      orderId,
      amountCents,
      status: declined ? 'declined' : 'succeeded',
      ...(declined && { reason: 'The amount is over the $1,000 limit of the simulated card.' }),
    };
    this.logger.log(`Charge ${charge.chargeId} for order ${orderId} ${charge.status}`);
    return charge;
  }
}
