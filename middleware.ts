import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getRequestContext } from '@cloudflare/next-on-pages';
import { verifyAdminToken } from './lib/authToken';

function getSecret(): string | undefined {
  try {
    const env = getRequestContext()?.env as any;
    if (env?.AUTH_SECRET || env?.ADMIN_PASSWORD) {
      return env.AUTH_SECRET || env.ADMIN_PASSWORD;
    }
  } catch {}
  return process.env.AUTH_SECRET || process.env.ADMIN_PASSWORD;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Protect all routes starting with /admin, except /admin/login
  if (pathname.startsWith('/admin') && pathname !== '/admin/login') {
    const session = request.cookies.get('admin_session');
    const isValid = await verifyAdminToken(session?.value, getSecret());

    if (!isValid) {
      const loginUrl = new URL('/admin/login', request.url);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*'],
};
