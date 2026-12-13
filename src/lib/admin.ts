/**
 * Owner dashboard helpers: the sign-in session, password check, sign-in throttling and the small parsers the
 * page-view endpoint uses. Server only (reads Worker secrets).
 *
 * Session: a cookie `pk_admin=<expiry>.<signature>`, signed with HMAC-SHA256. The key is derived from
 * ADMIN_PASSWORD + IP_HASH_SALT, so changing the password signs everyone out. HttpOnly, Secure, SameSite=Strict.
 */
import { env } from 'cloudflare:workers';
import { sha256Hex } from './lead';

export const SESSION_COOKIE = 'pk_admin';
const SESSION_DAYS = 7;
/** Failed sign-ins allowed per connection before it has to wait. */
export const LOGIN_LIMIT = { max: 5, windowMinutes: 15 };

const enc = new TextEncoder();

async function hmacKey(): Promise<CryptoKey | null> {
  if (!env.ADMIN_PASSWORD) return null;
  return crypto.subtle.importKey(
    'raw',
    enc.encode(`pk-admin-session:${env.ADMIN_PASSWORD}:${env.IP_HASH_SALT ?? ''}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string) => {
  if (!/^[0-9a-f]+$/.test(hex) || hex.length % 2) return null;
  return new Uint8Array(hex.match(/../g)!.map((h) => parseInt(h, 16)));
};

export const adminConfigured = () => Boolean(env.ADMIN_PASSWORD && env.ADMIN_PASSWORD.length >= 10);

/** A new signed session value, valid for SESSION_DAYS. */
export async function createSession(): Promise<{ value: string; maxAge: number } | null> {
  const key = await hmacKey();
  if (!key) return null;
  const maxAge = SESSION_DAYS * 86_400;
  const exp = String(Math.floor(Date.now() / 1000) + maxAge);
  const sig = toHex(await crypto.subtle.sign('HMAC', key, enc.encode(exp)));
  return { value: `${exp}.${sig}`, maxAge };
}

/** True when the cookie carries an unexpired session signed with the current password. */
export async function isSignedIn(cookieValue: string | undefined): Promise<boolean> {
  if (!cookieValue || !adminConfigured()) return false;
  const [exp, sig] = cookieValue.split('.');
  if (!exp || !sig || !/^\d{10}$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  const key = await hmacKey();
  const bytes = fromHex(sig);
  if (!key || !bytes) return false;
  return crypto.subtle.verify('HMAC', key, bytes, enc.encode(exp)); // constant-time comparison
}

/** Compares the typed password with ADMIN_PASSWORD without leaking timing (both are hashed first). */
export async function passwordMatches(typed: string): Promise<boolean> {
  if (!adminConfigured() || typeof typed !== 'string' || typed.length > 200) return false;
  const [a, b] = await Promise.all([sha256Hex(`pw:${typed}`), sha256Hex(`pw:${env.ADMIN_PASSWORD}`)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const sessionCookie = (value: string, maxAge: number) =>
  `${SESSION_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
export const clearedCookie = () => `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;

export const ipOf = (request: Request, fallback?: string) => request.headers.get('cf-connecting-ip') ?? fallback ?? '';
export const hashIp = (ip: string) => sha256Hex(`${env.IP_HASH_SALT ?? ''}:${ip}`);

/** Today's date in India (the owners' time zone), as YYYY-MM-DD. */
export const indiaDay = (d = new Date()) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);

/** Same-origin POSTs only: a request from another site's page is refused. */
export const sameOrigin = (request: Request, url: URL) => {
  const origin = request.headers.get('origin');
  return !origin || origin === url.origin;
};

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|whatsapp|curl|wget|python|monitor/i;
export const isBot = (ua: string) => !ua || BOT.test(ua);

export const deviceOf = (ua: string) =>
  /ipad|tablet|(android(?!.*mobile))/i.test(ua) ? 'tablet' : /mobi|iphone|android/i.test(ua) ? 'mobile' : 'desktop';

/** The referring site's host name, or null for direct visits and links from our own pages. */
export function referrerHost(raw: unknown, ownHost: string): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const host = new URL(raw).hostname.replace(/^www\./, '').slice(0, 100);
    return host && host !== ownHost ? host : null;
  } catch {
    return null;
  }
}

/** A clean page path: starts with /, no query or fragment, at most 200 characters. */
export function cleanPagePath(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//')) return null;
  const path = raw.split(/[?#]/)[0].slice(0, 200);
  return /^[\w\-./~%]*$/.test(path) ? path : null;
}
