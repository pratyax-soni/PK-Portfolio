# Launch checklist

Kept current phase by phase; completed in Phase 8.

## Leads (Phase 5)
- [ ] Cloudflare account; `pnpm wrangler login`
- [ ] Create the database: `pnpm wrangler d1 create pk-solutions-leads`. Copy the `database_id` it prints into
      `wrangler.jsonc`, and set the same value as the `D1_DATABASE_ID` build variable (read by
      `cloudflare.config.ts`). The two must match.
- [ ] Apply migrations to production: `pnpm db:migrate:remote`
- [ ] Turnstile: Cloudflare dashboard → Turnstile → add widget for the site's hostname. Put the **site key**
      in `PUBLIC_TURNSTILE_SITE_KEY` (build variable) and the **secret key** with
      `pnpm wrangler secret put TURNSTILE_SECRET`
- [ ] Brevo account, verified sender, API key (see `docs/lead-ops.md`)
- [ ] Secrets: `pnpm wrangler secret put` for `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `LEAD_NOTIFY_EMAIL`,
      `IP_HASH_SALT` (any long random string)
- [ ] Send a real enquiry on the live site; confirm both emails arrive and the row has `notified_at` and
      `ack_sent_at`

## Preview deploy (done 12 Dec 2026)
The site is live for review at https://pk-solutions.pk-solutions.workers.dev (Cloudflare account signed in
with `pnpm wrangler login`). Pages only: the contact form needs the D1 database and secrets above first.
`SITE_URL` in `.env` is set to that address so canonical links, sitemap and share previews use it.

How it was deployed (wrangler can't yet read the adapter's build output by itself):
1. `pnpm build`
2. A wrangler config outside the repo with `main` = `.cloudflare/output/v1/workers/default/bundle/entry.mjs`,
   `assets.directory` = `.cloudflare/output/v1/workers/default/assets`, binding `ASSETS`,
   compatibility date `2026-12-01`, flag `nodejs_compat`.
   It must also carry the live `d1_databases` entry from `wrangler.jsonc` (env.production), or the contact form,
   chat and dashboard lose their database. Observability on. Secrets stay as they are.
3. `pnpm wrangler deploy --config <that file>`
Phase 8 turns this into a proper `pnpm deploy` with the D1 binding and secrets.

## Performance record (Phase 7)
PageSpeed Insights, mobile (Moto G Power, slow 4G), live site, 12 Dec 2026:

| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |
| --- | --- | --- | --- | --- | --- | --- | --- |
| / | 100 | 100 | 100 | 100 | 0.9 s | 0 | 0 ms |
| /work | 100 | 100 | 100 | 100 | 0.8 s | 0 | 0 ms |
| /blog/five-jobs-a-small-business-should-automate-first | 100 | 100 | 100 | 100 | 0.8 s | 0 | 0 ms |

`pnpm check:budget`: largest page 7.0 KB JS gzipped (budget 120 KB). `pnpm audit:a11y`: 0 violations on
22 pages × 2 themes × 2 widths. Re-run PageSpeed Insights (pagespeed.web.dev) after every content change
that adds images or scripts.

## CMS (Phase 6)
- [ ] Push the repository to GitHub
- [ ] Keystatic GitHub App, callback URL, build variables and secrets (steps in `docs/cms.md`)
- [ ] Sign in at `https://<domain>/keystatic` and publish a test post; check it appears on /blog, /rss.xml and
      /sitemap.xml after the rebuild

## Custom domain later
1. Buy the domain (any registrar).
2. Add it to Cloudflare (move its nameservers to Cloudflare).
3. Workers & Pages → `pk-solutions` → Settings → Domains & Routes → add the custom domain.
4. Update `SITE_URL` to the new address and redeploy (canonical links, sitemap, OG tags).
5. Add the new hostname to the Turnstile widget, and the new Keystatic callback URL to the GitHub App.
6. Authenticate the domain in Brevo (DKIM, DMARC) and switch `BREVO_SENDER_EMAIL` to an address on it.
