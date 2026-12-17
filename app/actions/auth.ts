'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getRequestContext } from '@cloudflare/next-on-pages';
import { createAdminToken, verifyAdminToken } from '../../lib/authToken';

function getAuthEnv() {
  let env: any = {};
  try {
    env = getRequestContext()?.env || {};
  } catch {}
  const ADMIN_USERNAME = env.ADMIN_USERNAME || process.env.ADMIN_USERNAME;
  const ADMIN_PASSWORD = env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD;
  const AUTH_SECRET = env.AUTH_SECRET || process.env.AUTH_SECRET || ADMIN_PASSWORD;
  return { ADMIN_USERNAME, ADMIN_PASSWORD, AUTH_SECRET };
}

export async function login(formData: FormData) {
  const username = formData.get('username');
  const password = formData.get('password');

  const { ADMIN_USERNAME, ADMIN_PASSWORD, AUTH_SECRET } = getAuthEnv();

  if (!ADMIN_USERNAME || !ADMIN_PASSWORD || !AUTH_SECRET) {
    return { error: 'Server configuration error. Admin credentials not set.' };
  }

  if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
    const token = await createAdminToken(AUTH_SECRET);
    const cookieStore = await cookies();
    cookieStore.set('admin_session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24, // 1 day
      path: '/',
    });
    
    redirect('/admin');
  } else {
    return { error: 'Invalid username or password' };
  }
}

export async function isAdminSession(): Promise<boolean> {
  try {
    const { AUTH_SECRET } = getAuthEnv();
    const cookieStore = await cookies();
    const token = cookieStore.get('admin_session')?.value;
    return await verifyAdminToken(token, AUTH_SECRET);
  } catch {
    return false;
  }
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete('admin_session');
  redirect('/admin/login');
}
