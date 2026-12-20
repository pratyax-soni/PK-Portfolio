// Bindings declared in cloudflare.config.ts, as seen by `import { env } from 'cloudflare:workers'`.
// Only the D1 type is borrowed from workers-types: a global reference would replace the DOM types.
type D1Database = import('@cloudflare/workers-types').D1Database;

declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    BREVO_API_KEY?: string;
    BREVO_SENDER_EMAIL?: string;
    LEAD_NOTIFY_EMAIL?: string;
    TURNSTILE_SECRET?: string;
    IP_HASH_SALT?: string;
    ADMIN_PASSWORD?: string;
    GEMINI_API_KEY?: string;
    GEMINI_MODEL?: string;
    GROQ_API_KEY?: string;
    GROQ_MODEL?: string;
    WHATSAPP_TOKEN?: string;
    WHATSAPP_PHONE_NUMBER_ID?: string;
    WHATSAPP_NOTIFY_TO?: string;
    WHATSAPP_TEMPLATE?: string;
  }
}

interface ImportMetaEnv {
  readonly PUBLIC_TURNSTILE_SITE_KEY?: string;
}

declare module 'cloudflare:workers' {
  export const env: Cloudflare.Env;
}
