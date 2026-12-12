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
