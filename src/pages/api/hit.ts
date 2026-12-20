/**
 * POST /api/hit: one page view, sent by src/scripts/track.ts. Stores the path, the referring site's host, the
 * country, the device type and a daily-changing visitor hash. No IP address, no cookie. Rows older than 13 months
 * are deleted now and then by this endpoint. Answers 204 always
 * (except to other sites), so a failure never shows to the visitor.
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { cleanPagePath, deviceOf, indiaDay, ipOf, isBot, referrerHost, sameOrigin } from '../../lib/admin';
import { sha256Hex } from '../../lib/lead';

export const prerender = false;

const done = (status = 204) => new Response(null, { status, headers: { 'cache-control': 'no-store' } });

export const ALL: APIRoute = () => new Response(null, { status: 405, headers: { allow: 'POST' } });

/** Visit records are kept 13 months (privacy notice), then deleted. */
const KEEP_DAYS = 396;

export const POST: APIRoute = async ({ request, url, clientAddress, locals }) => {
  if (!sameOrigin(request, url)) return done(403);
  const ua = request.headers.get('user-agent') ?? '';
  if (isBot(ua)) return done();
  if (Number(request.headers.get('content-length') ?? 0) > 1024) return done(413);

  let body: { p?: unknown; r?: unknown };
  try {
    body = JSON.parse((await request.text()).slice(0, 1024));
  } catch {
    return done(400);
  }
  const path = cleanPagePath(body?.p);
  if (!path || path.startsWith('/admin') || path.startsWith('/api/') || path.startsWith('/keystatic')) return done();

  try {
    const day = indiaDay();
    const visitor = (await sha256Hex(`${env.IP_HASH_SALT ?? ''}:${day}:${ipOf(request, clientAddress)}:${ua}`)).slice(0, 32);
    const cf = (request as Request & { cf?: { country?: string } }).cf;
    const country = (cf?.country ?? request.headers.get('cf-ipcountry') ?? '').slice(0, 2).toUpperCase() || null;
    await env.DB.prepare('INSERT INTO page_views (day, path, referrer, country, device, visitor) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(day, path, referrerHost(body?.r, url.hostname.replace(/^www\./, '')), country, deviceOf(ua), visitor)
      .run();

    // Now and then (about 1 visit in 100), delete visit records older than 13 months, after the response.
    if (Math.random() < 0.01) {
      const cutoff = indiaDay(new Date(Date.now() - KEEP_DAYS * 86_400_000));
      const cleanup = env.DB.prepare('DELETE FROM page_views WHERE day < ?')
        .bind(cutoff)
        .run()
        .catch((err) => console.error('[hit] cleanup failed', err));
      (locals as { cfContext?: { waitUntil(p: Promise<unknown>): void } }).cfContext?.waitUntil(cleanup);
    }
  } catch (err) {
    console.error('[hit] could not save a page view', err);
  }
  return done();
};
