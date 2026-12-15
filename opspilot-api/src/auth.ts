import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';

const decode = (part: string): Record<string, unknown> => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

/** The email in a token the dashboard signed, or null if the token cannot be trusted. */
export function emailFrom(token: string, secret: string, now = Date.now() / 1000): string | null {
  const [header, payload, signature, extra] = token.split('.');
  if (!header || !payload || !signature || extra !== undefined) return null;

  const expected = createHmac('sha256', secret).update(`${header}.${payload}`).digest();
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  try {
    const { alg } = decode(header);
    const { aud, exp, sub } = decode(payload);
    const forUs = aud === 'opspilot-api' || (Array.isArray(aud) && aud.includes('opspilot-api'));
    if (alg !== 'HS256' || !forUs || typeof exp !== 'number' || exp <= now) return null;
    return typeof sub === 'string' && sub ? sub : null;
  } catch {
    return null;
  }
}

/** Lets in only calls the dashboard signed, and notes who made them. */
@Injectable()
export class DashboardGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ headers: Record<string, string>; user?: string }>();
    const secret = process.env.DASHBOARD_API_SECRET?.trim() ?? '';
    const token = request.headers.authorization?.replace(/^Bearer /, '') ?? '';
    // A short secret could be guessed, so it counts as not set. The dashboard uses the same limit.
    const email = secret.length >= 32 ? emailFrom(token, secret) : null;
    if (!email) throw new UnauthorizedException('Sign in to the dashboard.');
    request.user = email;
    return true;
  }
}
