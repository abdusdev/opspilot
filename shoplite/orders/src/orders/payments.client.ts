import { Injectable, Logger } from '@nestjs/common';
import { callService, ServiceUnreachableError } from '../common/call-service';

/** Longer than the Redis timeout in payments, so its own error arrives first. */
const PAYMENT_TIMEOUT_MS = 6000;

export type PaymentResult =
  | { outcome: 'succeeded' }
  | { outcome: 'declined'; reason: string }
  | { outcome: 'unavailable' };

@Injectable()
export class PaymentsClient {
  private readonly logger = new Logger('PaymentsClient');
  private readonly baseUrl = process.env.PAYMENTS_URL ?? 'http://localhost:4002';

  async charge(orderId: number, amountCents: number, idempotencyKey: string): Promise<PaymentResult> {
    let response: Response;
    try {
      response = await callService('payments', `${this.baseUrl}/charges`, {
        method: 'POST',
        body: { orderId, amountCents, idempotencyKey },
        timeoutMs: PAYMENT_TIMEOUT_MS,
      });
    } catch (error) {
      if (!(error instanceof ServiceUnreachableError)) throw error;
      return this.unavailable(orderId, error.message);
    }
    if (!response.ok) return this.unavailable(orderId, `payments answered ${response.status}`);

    const charge = (await response.json().catch(() => null)) as { status?: string; reason?: string } | null;
    if (charge?.status === 'succeeded') return { outcome: 'succeeded' };
    if (charge?.status === 'declined') return { outcome: 'declined', reason: charge.reason ?? 'The card was declined.' };
    return this.unavailable(orderId, 'payments sent an answer that could not be understood');
  }

  private unavailable(orderId: number, why: string): PaymentResult {
    this.logger.error(`Payment for order ${orderId} failed: ${why}`);
    return { outcome: 'unavailable' };
  }
}
