import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { LoadTestUser } from './load-test';
import { SessionService } from './session.service';

export type SignedInRequest = Request & { userId?: number };

/** Lets only signed-in users through, and the load test while load-test mode is on. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    private readonly loadTest: LoadTestUser,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<SignedInRequest>();
    const userId = this.sessions.userId(request) ?? (await this.loadTest.userId(request));
    if (!userId) throw new UnauthorizedException('Sign in to continue.');
    request.userId = userId;
    return true;
  }
}

/** The signed-in user's ID, on a route protected by SessionGuard. */
export const UserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<SignedInRequest>().userId,
);
