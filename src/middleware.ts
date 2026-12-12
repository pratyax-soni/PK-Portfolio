/**
 * Security headers on responses the Worker generates (the lead API, on-demand error pages).
 * Static files get the same set from public/_headers. Kept identical on purpose: change both together.
 */
import { defineMiddleware } from 'astro:middleware';

const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};
const BASE_CSP = "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'";

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  // Prerendered pages are built once at build time; their headers come from public/_headers instead.
  if (context.isPrerendered) return response;
  try {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      if (!response.headers.has(name)) response.headers.set(name, value);
    }
    // JSON answers get a strict CSP of their own; HTML keeps the page's <meta> CSP plus framing rules.
    const isJson = response.headers.get('content-type')?.includes('application/json');
    if (!response.headers.has('Content-Security-Policy')) {
      response.headers.set('Content-Security-Policy', isJson ? "default-src 'none'; frame-ancestors 'none'" : BASE_CSP);
    }
  } catch {
    // Some responses (e.g. redirects) have immutable headers: leave them as they are.
  }
  return response;
});
