import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CallOptions, callService, ServiceUnreachableError } from '../common/call-service';

const UNAVAILABLE = 'The shop is unavailable right now. Try again.';
const TOO_SLOW = 'The shop took too long to answer. Try again.';

export interface OrdersFile {
  content: Buffer;
  type: string;
  disposition: string;
}

/** Every call the gateway makes to the orders service. */
@Injectable()
export class OrdersClient {
  private readonly logger = new Logger('OrdersClient');
  private readonly baseUrl = process.env.ORDERS_URL ?? 'http://localhost:4001';

  /** Returns orders' response. Throws 503 or 504 when there is none. */
  async send(path: string, options?: CallOptions): Promise<Response> {
    try {
      return await callService('orders', `${this.baseUrl}${path}`, options);
    } catch (error) {
      if (!(error instanceof ServiceUnreachableError)) throw error;
      this.logger.error(error.message);
      if (error.timedOut) throw new GatewayTimeoutException(TOO_SLOW);
      throw new ServiceUnavailableException(UNAVAILABLE);
    }
  }

  /** Returns the JSON body of a successful call. An error from orders keeps its status and message. */
  async json<T>(path: string, options?: CallOptions): Promise<T> {
    const response = await this.send(path, options);
    const body = await this.read(response, () => response.json());
    if (!response.ok) this.fail(response, body, path, options);
    return body as T;
  }

  /** Returns a file from orders, such as an invoice. Errors are handled as in `json`. */
  async file(path: string, options?: CallOptions): Promise<OrdersFile> {
    const response = await this.send(path, options);
    if (!response.ok) this.fail(response, await this.read(response, () => response.json()), path, options);
    return {
      content: Buffer.from(await this.read(response, () => response.arrayBuffer())),
      type: response.headers.get('content-type') ?? 'application/octet-stream',
      disposition: response.headers.get('content-disposition') ?? 'attachment',
    };
  }

  private read<T>(response: Response, body: () => Promise<T>): Promise<T> {
    return body().catch(() => {
      this.logger.error(`orders sent an unreadable response with status ${response.status}`);
      throw new BadGatewayException(UNAVAILABLE);
    });
  }

  private fail(response: Response, body: unknown, path: string, options?: CallOptions): never {
    this.logger.warn(`orders answered ${response.status} to ${options?.method ?? 'GET'} ${path}`);
    throw new HttpException(body as object, response.status);
  }
}
