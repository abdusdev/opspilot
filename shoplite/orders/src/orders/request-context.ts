import { BadRequestException, createParamDecorator, ExecutionContext, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';

function header(context: ExecutionContext, name: string): string {
  const value = context.switchToHttp().getRequest<Request>().headers[name];
  return typeof value === 'string' ? value : '';
}

/**
 * The signed-in user. Only the gateway can reach this service, and it sets this header
 * from the user's session.
 */
export const UserId = createParamDecorator((_data: unknown, context: ExecutionContext): number => {
  const value = header(context, 'x-user-id');
  if (!/^[1-9]\d{0,8}$/.test(value)) throw new BadRequestException('x-user-id must be a user number');
  return Number(value);
});

/** The same key means the same order, however many times it is sent. */
export const IdempotencyKey = createParamDecorator((_data: unknown, context: ExecutionContext): string => {
  const value = header(context, 'idempotency-key');
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(value)) {
    throw new BadRequestException('Idempotency-Key must be 8 to 100 letters, digits, hyphens or underscores');
  }
  return value;
});

/** The :id of an order. Anything that cannot be an order number is simply not found. */
export const OrderId = createParamDecorator((_data: unknown, context: ExecutionContext): number => {
  const { id } = context.switchToHttp().getRequest<Request>().params;
  if (typeof id !== 'string' || !/^[1-9]\d{0,8}$/.test(id)) throw new NotFoundException('We could not find that order.');
  return Number(id);
});
