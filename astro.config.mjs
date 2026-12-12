// @ts-check
import { existsSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import keystatic from '@keystatic/astro';
import tailwindcss from '@tailwindcss/vite';

// The public URL lives in ONE place: the SITE_URL env var (.env locally, build settings in Cloudflare).
if (existsSync('.env')) process.loadEnvFile('.env');
const SITE_URL = process.env.SITE_URL;
if (!SITE_URL) {
  console.warn('[pk] SITE_URL is not set; canonical URLs will use http://localhost:4321.');
}

// `pnpm cms` sets PK_CMS=1: the dev server then runs in Node without the Cloudflare adapter, because
// Keystatic's local mode must write files and can't inside Cloudflare's runtime. /api/leads won't work there.
const CMS_MODE = process.env.PK_CMS === '1';
// Keystatic's admin UI and API routes are only built where they can work: local CMS mode, or GitHub mode
// once PUBLIC_KEYSTATIC_GITHUB_REPO is set (GitHub sign-in then guards every edit). Otherwise /keystatic and
// /api/keystatic/* don't exist in production at all.
const CMS_ENABLED = CMS_MODE || Boolean(process.env.PUBLIC_KEYSTATIC_GITHUB_REPO);

// Pages are static by default. A server route opts out with `export const prerender = false`.
export default defineConfig({
  site: SITE_URL || 'http://localhost:4321',
  trailingSlash: 'ignore',
  adapter: CMS_MODE ? undefined : cloudflare(),
  integrations: [react(), ...(CMS_ENABLED ? [keystatic()] : [])],
  // The site's CSS is ~7 KB gzipped: inlining it removes a render-blocking request on first visit.
  // format 'file' writes /work.html (not /work/index.html), which Cloudflare serves at /work with no redirect,
  // matching our links, sitemap and canonical URLs (no trailing slash).
  build: { inlineStylesheets: 'always', format: 'file' },
  // Content-Security-Policy as a <meta> tag on every page, with a hash for each inline script and style, so no
  // 'unsafe-inline' for scripts. The only third-party code is Cloudflare Turnstile (loaded on the contact form).
  // Inline style attributes (animation delays such as style="--i:2") are allowed: they cannot run code.
  // frame-ancestors and the other headers can't go in a <meta>: they are in public/_headers and src/middleware.ts.
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        'frame-src https://challenges.cloudflare.com https://cal.com',
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "manifest-src 'self'",
        "worker-src 'self'",
      ],
      scriptDirective: { resources: ["'self'", 'https://challenges.cloudflare.com'] },
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }] },
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
