// @ts-check
import { existsSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// The public URL lives in ONE place: the SITE_URL env var (.env locally, build settings in Cloudflare).
if (existsSync('.env')) process.loadEnvFile('.env');
const SITE_URL = process.env.SITE_URL;
if (!SITE_URL) {
  console.warn('[pk] SITE_URL is not set; canonical URLs will use http://localhost:4321.');
}

// Pages are static by default. A server route opts out with `export const prerender = false`.
export default defineConfig({
  site: SITE_URL || 'http://localhost:4321',
  trailingSlash: 'ignore',
  adapter: cloudflare(),
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
  },
});
