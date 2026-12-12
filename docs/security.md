# Security

How the site is protected, what was checked, and what still needs a person. Last audit: 12 Dec 2026.
This is a record of what we did and tested. It is not a certification and doesn't promise the site can't be attacked.

## What is exposed

The site is static pages plus **one** server route.

| Path | Who can call it | What it does |
|---|---|---|
| All pages, `/_astro/*`, images, `/rss.xml`, `/sitemap.xml`, `/robots.txt`, `/llms.txt` | Anyone (read-only) | Static files from Cloudflare's asset store |
| `POST /api/leads` | Anyone, from our own pages | Validates an enquiry, checks Turnstile, rate-limits, saves it to D1, sends emails |
| `/keystatic`, `/api/keystatic/*` | Built **only** when `PUBLIC_KEYSTATIC_GITHUB_REPO` is set; then GitHub sign-in guards every edit | The CMS |

There is no login, no admin page and no debug route on the live site. No visitor data is ever sent back to the browser.

## Controls in place

**Headers** (`public/_headers` for static files, `src/middleware.ts` for Worker responses; keep them identical):
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`. Add `preload` only after the custom domain
  is final and every subdomain serves HTTPS.
- `Content-Security-Policy: frame-ancestors 'none'` and `X-Frame-Options: DENY`, so other sites can't frame the site (stops clickjacking).
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy` (camera, mic, location, payment, USB and topics are off), `Cross-Origin-Opener-Policy: same-origin`.
- `/_astro/*` cached for a year (content-hashed). Pages revalidate on every visit. `/api/leads` is `no-store`.

**Content-Security-Policy** (a `<meta>` tag on every page, made by Astro from `security.csp` in `astro.config.mjs`):
- Scripts: our own files plus a SHA-256 hash for each inline script; the only outside script is Cloudflare
  Turnstile. There's no `'unsafe-inline'` or `'unsafe-eval'` for scripts.
- Styles: our own plus hashes. Inline `style=""` attributes are allowed (animation delays). They can't run code.
- Images, fonts, fetch: same origin only. Frames: Turnstile and Cal.com only. `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`.
- Adding a third-party script, font, image host or embed means adding it here first, or the browser blocks it.

**Lead endpoint** (`src/pages/api/leads.ts`, `src/lib/lead.ts`):
- POST only (others → 405 with `Allow: POST`). JSON only (→ 415). Body capped at 16 KB, read in chunks with a limit (→ 413).
- `Origin` must be our own site when present (→ 403). No CORS headers are sent, so other sites can't read responses.
- Strict schema (zod): length limits on every field, no line breaks or control characters in name/company
  (no email header injection), email format, service must be a slug that exists, message 10–5000 characters.
- Turnstile is verified on the server with the secret. Missing token or secret → refused (fails closed).
- Rate limit: 5 enquiries per hour per IP, counted from D1 using a salted hash of the IP (the raw IP is never stored).
- Duplicate protection: each form load has a `submissionId`; a resend of the same one never creates a second lead.
- Honeypot: answered as success, nothing stored (so bots learn nothing).
- D1 queries are parameterised (`.bind`). The HTML emails escape every visitor value.
- Errors are generic JSON. No stack traces, SQL or paths are sent back.
- The lead is saved before any email is sent. If Brevo or WhatsApp fails, the lead is kept and the failure goes into `email_error`.
- The auto-acknowledgement doesn't repeat the visitor's message. Otherwise anyone could type a stranger's
  address and use our verified sender to deliver their own text.

**Secrets**: only in `.dev.vars` (git-ignored) locally and `wrangler secret put` in production. The only
`PUBLIC_*` values (safe to be public) are the Turnstile **site** key and the Keystatic repo name. The 12 Dec 2026
scan found no keys in git history, the build output or the browser bundles, and no source maps are published.

## Tests run (12 Dec 2026, local build)

Script: `bash <scratchpad>/sec/api.sh` style checks with curl against `pnpm preview`. All passed:
XSS and SQL text are stored as plain text and escaped in emails · CR/LF in name → 400 · bad emails → 400 ·
missing fields → 400 with plain messages · unknown service → 400 · array / broken JSON / bad UTF-8 → 400 ·
empty Turnstile token → 400 · message over 5000 → 400 · body over 16 KB → 413 · `text/plain` → 415 ·
another site's Origin → 403 · OPTIONS gives no `Access-Control-Allow-Origin` · PUT/DELETE/GET → 405 ·
6th post in an hour → 429 · same submissionId twice → one row · honeypot → 200, nothing stored.
Every page in the sitemap was loaded in Chrome with the CSP: no violations, no console errors, Turnstile still issues a token.
`/keystatic`, `/.env`, `/.dev.vars`, `/.git/config` → 404.

## Founder actions (Cloudflare dashboard, can't be done in code)

Steps 2–4 are zone settings: they need the custom domain added to Cloudflare. A `*.workers.dev` address has
no zone, so until then the app's own limits (Turnstile, 5 per hour, 16 KB cap) are the protection.


0. **Changing keys:** paste them into `keys.local.env` (git-ignored; `pnpm keys` creates it) and run `pnpm keys`.
   It checks for mix-ups, uploads the Brevo key and Turnstile secret, saves the site key in `.env` and erases the secrets
   from the file. A new site key needs a rebuild + deploy.
1. **Before the form goes live (Phase 8):** `wrangler secret put` for `BREVO_API_KEY`, `TURNSTILE_SECRET`,
   `IP_HASH_SALT` (a long random string) and, if used, `WHATSAPP_TOKEN`. Create the Turnstile widget for the
   real hostname only. Never use the test keys in production.
2. **Rate limiting rule** (the free plan includes one rule): Security → WAF → Rate limiting rules →
   URI path equals `/api/leads`, method POST, 10 requests per 10 seconds per IP → Block for 10 s. This stops floods
   before they reach the Worker and D1. The app's own 5-per-hour limit stays.
3. **Bot Fight Mode** on (Security → Bots). Free.
4. **Always Use HTTPS** and **minimum TLS 1.2** (SSL/TLS → Edge Certificates) once the custom domain is added.
   `*.workers.dev` is already HTTPS-only.
5. **Access control on the dashboard:** two-factor login for both founders' Cloudflare, GitHub and Brevo
   accounts. Give Wrangler/API tokens only the permissions they need and delete old ones.
6. **Brevo:** turn on IP allow-listing for API keys only if you have a fixed IP (Workers don't, so leave it off).
   Rotate the key if it is ever pasted into chat, email or a file that's shared.
7. **Notifications:** Cloudflare → Notifications → add "Workers: error rate" (or "Usage-based billing"
   if offered) and email both founders.

## Monitoring

- `wrangler tail pk-solutions --format pretty` shows live logs. Lines start `[leads]`: Turnstile rejections,
  rate limits (429s in the request log), Brevo/WhatsApp failures, database errors. Logs never contain the
  message, phone number or secrets. Error bodies from Brevo/Meta are logged so problems can be fixed.
- Worker → Metrics in the dashboard: request count, errors (5xx) and CPU time. A sudden jump in 4xx/429 on
  `/api/leads` means someone is hammering the form.
- Weekly: `SELECT COUNT(*), SUM(email_error IS NOT NULL) FROM leads WHERE created_at > datetime('now','-7 day')`
  to spot leads whose emails failed.

## If something goes wrong

- **Bad deploy:** Workers & Pages → pk-solutions → Deployments → pick the last good version → Rollback (or
  `wrangler rollback`). Takes effect in seconds; D1 data isn't touched.
- **Leaked key:** rotate it at the provider first (Brevo, Cloudflare, Meta, Turnstile), then
  `wrangler secret put` the new one and redeploy. Check provider logs for use you don't recognise.
- **Spam flood:** tighten the WAF rate-limit rule, switch Turnstile to "Managed" or "Interactive" mode, and
  check D1 for junk rows (`docs/lead-ops.md` explains deleting a lead).
- **Possible data breach** (someone reads the leads table): note what and when, rotate every key, and tell the
  affected people. Under India's DPDP Act, the Board and those people must also be told. Get legal advice on timing.

## Known gaps

- `css-what@7.0.0` has three moderate advisories (deep nesting crashes, CSS delimiter handling). It's reached
  only through `astro → svgo` at **build time** on our own files, never with visitor input. It waits for an
  Astro update; forcing 8.x through an override could break svgo.
- No privacy notice page exists yet, and the form doesn't link to one. See Privacy below.
- Rate limiting relies on D1 counts plus the dashboard rule. The free plan has no per-route Workers rate-limit binding set up.
- Requests without an `Origin` header (scripts, not browsers) aren't blocked: Turnstile and the rate limit are what stop them.

## Privacy (recommendations, not legal advice)

The form collects name, email, optional phone and company, the service, the message, a salted IP hash and the
browser's user-agent. They are kept in D1 in the founders' inbox and in Brevo's transactional logs.
There is no analytics script yet and the site sets no cookies. Turnstile (Cloudflare) loads only when someone starts
filling in the form; Cal.com only if a booking link is set and clicked. If Cloudflare Web Analytics is added later,
mention it in the privacy notice and add its script host to the CSP.
- Add a short privacy notice page (who you are, what the form collects, why, how long, how to ask for
  deletion, contact email) and link it beside the Send button. Indian DPDP Act 2023 and GDPR (for EU visitors)
  both expect this. Have it checked by someone qualified before claiming compliance with either.
- Decide on retention, for example deleting leads that didn't become projects after 24 months, and write it in the notice.
- Deletion requests: follow `docs/lead-ops.md` → "Delete a lead".
