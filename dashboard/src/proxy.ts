import { NextResponse, type NextRequest } from 'next/server';
import { baseUrl } from '@/lib/server/auth-config';
import { currentUser } from '@/lib/server/session';

/** Every page and every API call needs sign-in. Only signing in itself is open. */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  if (pathname === '/signin' || pathname.startsWith('/auth/')) return NextResponse.next();
  if (await currentUser(request)) return NextResponse.next();

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ message: 'Sign in to continue.' }, { status: 401 });
  }
  const signIn = new URL('/signin', baseUrl());
  signIn.searchParams.set('returnTo', `${pathname}${search}`);
  return NextResponse.redirect(signIn);
}

export const config = {
  // The app's own scripts, styles and fonts are the same for everyone.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg).*)'],
};
