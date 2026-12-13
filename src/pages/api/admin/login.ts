/**
 * POST /api/admin/login (form post from /admin/login). Checks the password, throttles failures per hashed IP,
 * sets the signed session cookie and sends the owner to /admin. Every answer is a redirect, so nothing about
 * the password is ever returned.
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import {
  LOGIN_LIMIT,
  adminConfigured,
  createSession,
  hashIp,
  ipOf,
  passwordMatches,
  sameOrigin,
  sessionCookie,
} from '../../../lib/admin';

export const prerender = false;

const go = (to: string, cookie?: string) =>
  new Response(null, {
    status: 303,
    headers: { location: to, 'cache-control': 'no-store', ...(cookie ? { 'set-cookie': cookie } : {}) },
  });

export const ALL: APIRoute = () => new Response(null, { status: 405, headers: { allow: 'POST' } });

export const POST: APIRoute = async ({ request, url, clientAddress }) => {
  if (!sameOrigin(request, url)) return new Response(null, { status: 403 });
  if (!adminConfigured()) return go('/admin/login?e=setup');

  const ipHash = await hashIp(ipOf(request, clientAddress));
  const since = new Date(Date.now() - LOGIN_LIMIT.windowMinutes * 60_000).toISOString();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM admin_attempts WHERE ip_hash = ? AND ts > ?')
    .bind(ipHash, since)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= LOGIN_LIMIT.max) return go('/admin/login?e=wait');

  let password = '';
  try {
    const form = await request.formData();
    password = String(form.get('password') ?? '');
  } catch {
    return go('/admin/login?e=1');
  }

  if (!(await passwordMatches(password))) {
    await env.DB.prepare('INSERT INTO admin_attempts (ip_hash) VALUES (?)').bind(ipHash).run();
    return go('/admin/login?e=1');
  }

  await env.DB.prepare('DELETE FROM admin_attempts WHERE ip_hash = ?').bind(ipHash).run();
  const session = await createSession();
  if (!session) return go('/admin/login?e=setup');
  return go('/admin', sessionCookie(session.value, session.maxAge));
};
