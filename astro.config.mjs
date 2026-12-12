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

// Pages are static by default. A server route opts out with `export const prerender = false`.
export default defineConfig({
  site: SITE_URL || 'http://localhost:4321',
  trailingSlash: 'ignore',
  adapter: CMS_MODE ? undefined : cloudflare(),
  integrations: [react(), keystatic()],
  // The site's CSS is ~7 KB gzipped: inlining it removes a render-blocking request on first visit.
  // format 'file' writes /work.html (not /work/index.html), which Cloudflare serves at /work with no redirect,
  // matching our links, sitemap and canonical URLs (no trailing slash).
  build: { inlineStylesheets: 'always', format: 'file' },
  vite: {
    plugins: [tailwindcss()],
  },
});
