/** POST /api/admin/logout: clears the session cookie and returns to the sign-in page. */
import type { APIRoute } from 'astro';
import { clearedCookie, sameOrigin } from '../../../lib/admin';

export const prerender = false;

export const ALL: APIRoute = () => new Response(null, { status: 405, headers: { allow: 'POST' } });

export const POST: APIRoute = ({ request, url }) => {
  if (!sameOrigin(request, url)) return new Response(null, { status: 403 });
  return new Response(null, {
    status: 303,
    headers: { location: '/admin/login', 'set-cookie': clearedCookie(), 'cache-control': 'no-store' },
  });
};
