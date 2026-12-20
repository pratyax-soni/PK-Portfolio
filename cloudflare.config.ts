/**
 * Cloudflare Worker config, read by the Astro adapter (v15), the Vite plugin and wrangler.
 * Written as a plain object: the optional `cf/config` helpers only add types.
 *
 * Secrets are never written here. Locally they come from `.dev.vars` (git-ignored, copy
 * `.dev.vars.example`); in production set each one with `pnpm wrangler secret put NAME`.
 * D1 migrations live in `migrations/` (wrangler's default).
 */
/** Fixed local ID so the dev server and `pnpm db:migrate:local` use the same local file. */
const LOCAL_D1_ID = '00000000-0000-4000-8000-00000000d1d1';

export default {
  worker: {
    name: 'pk-solutions',
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat'],
    env: {
      /**
       * Leads database. Locally it lives in .cloudflare/state. In production set D1_DATABASE_ID
       * (build variable) to the real ID, and put the same ID in wrangler.jsonc for migrations.
       */
      DB: { type: 'd1', name: 'pk-solutions-leads', id: process.env.D1_DATABASE_ID || LOCAL_D1_ID },
      /** Brevo transactional email API key. */
      BREVO_API_KEY: { type: 'secret' },
      /** Verified Brevo sender address, e.g. hello@yourdomain.com. */
      BREVO_SENDER_EMAIL: { type: 'secret' },
      /** Where new-lead notifications go (the founders' inbox). */
      LEAD_NOTIFY_EMAIL: { type: 'secret' },
      /** Cloudflare Turnstile secret key (server side). */
      TURNSTILE_SECRET: { type: 'secret' },
      /** Random string used to hash visitor IPs, so raw IPs are never stored. */
      IP_HASH_SALT: { type: 'secret' },
      /** Password for the owner dashboard at /admin (set with `pnpm keys`). Unset = dashboard locked. */
      ADMIN_PASSWORD: { type: 'secret' },
      /** Website chatbot (free tiers). Gemini key: aistudio.google.com/apikey · Groq key: console.groq.com/keys. */
      GEMINI_API_KEY: { type: 'secret' },
      GROQ_API_KEY: { type: 'secret' },
      /** Optional model overrides when a provider retires a model, e.g. gemini-2.5-flash / llama-3.3-70b-versatile. */
      GEMINI_MODEL: { type: 'secret' },
      GROQ_MODEL: { type: 'secret' },
      /** Optional WhatsApp lead alert (Meta WhatsApp Cloud API). Leave unset to switch it off. */
      WHATSAPP_TOKEN: { type: 'secret' },
      WHATSAPP_PHONE_NUMBER_ID: { type: 'secret' },
      /** The founders' WhatsApp number, digits only with country code, e.g. 919876543210. */
      WHATSAPP_NOTIFY_TO: { type: 'secret' },
      /** Name of the approved message template (default new_lead). */
      WHATSAPP_TEMPLATE: { type: 'secret' },
    },
  },
};
