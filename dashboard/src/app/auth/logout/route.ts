import { NextResponse } from 'next/server';
import { baseUrl } from '@/lib/server/auth-config';
import { sameOrigin } from '@/lib/server/same-origin';
import { SESSION_COOKIE } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export function POST(request: Request): NextResponse {
  if (!sameOrigin(request)) return NextResponse.json({ message: 'Not allowed from there.' }, { status: 403 });

  const response = NextResponse.redirect(`${baseUrl()}/signin`, 303);
  response.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });
  return response;
}
