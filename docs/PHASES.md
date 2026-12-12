# Build phases

Paste one phase at a time. Use plan mode (Shift+Tab twice) before each, `/clear` between phases,
and commit after each. Every phase ends with `pnpm astro check && pnpm build && pnpm check:budget`
(or `/verify`), a summary, and a STOP for review.

Corrections to the original guide are applied below (see CLAUDE.md "Known traps"): Astro 7 on
Cloudflare Workers, server code in `src/pages/api/` (not `functions/`), "hybrid" means static output
with `prerender = false` on server routes, and Cloudflare config lives in `cloudflare.config.ts`.

## Phase 1 — Foundation
1. Configure astro.config.mjs: static output, @astrojs/cloudflare adapter,
   @astrojs/react, Tailwind v4 via @tailwindcss/vite, `site` from SITE_URL env.
2. Create src/styles/tokens.css with the light/dark tokens from CLAUDE.md, mapped into Tailwind via @theme.
3. Create BaseLayout.astro: SEO head slot, skip link, header (numbered nav 01 Work · 02 Services ·
   03 About + theme toggle), footer, inline blocking theme script with zero flash.
4. Create src/components/ThemeToggle.tsx as a single React island.
5. Create scripts/check-budget.mjs + `pnpm check:budget`: fails if built JS exceeds the gzip
   budget, prints a total-JS line.

Done when: `pnpm build` passes, `pnpm check:budget` prints a total < 120KB, the toggle works in
light/dark/system with no flash.

## Phase 2 — Brand + hero (the checkpoint that matters most)
1. Logo as inline SVG components in src/components/brand/: primary lockup, icon-only, monochrome.
   Geometric, quiet, legible at 16px. Not a rocket, hexagon or gradient blob.
2. favicon.svg + apple-touch-icon + 1200×630 OG template.
3. docs/brand.md: 2-paragraph rationale for the mark, palette, type, voice rules.
4. Hero only (src/components/home/Hero.astro): oversized Instrument Serif headline, pain-first
   promise about removing the boring part of a business, one quiet sub-line naming India + global
   + the 4 services, two text links ("Book a call →", "See work →"), thin hairline below.
   The ONE showpiece animation lives here, with a reduced-motion fallback.
5. Three headline options as a commented block at the top of Hero.astro.

Done when: `pnpm dev` renders a hero that would sit well on herasymenkox.com, but warmer.
STOP: the founder picks a headline before anything else.

## Phase 3 — Home page body
Sections in order: 01/02/03 index strip (large text links) → services as editorial numbered rows
(not cards) → how-it-works 4-step timeline → featured work asymmetric grid from Keystatic (with the
"Concept" empty state) → why two people + 3 principles → testimonials (auto-hide when empty) →
blog teaser (3 latest) → tech stack strip → final CTA band with Cal.com, WhatsApp, tel links.
Extract primitives: Section.astro, Eyebrow.astro, Hairline.astro, NumberedRow.astro.

Done when: full home page builds, keyboard-navigable, no layout shift.

## Phase 4 — Services + About
/services, /services/[slug] for web-apps, mobile-apps, automation, freelance-dev (Keystatic), /about.
Service page: promise headline, who it's for, what's included, process, FAQ with FAQPage JSON-LD, CTA.
About: the two-person argument, principles, stack, GitHub / LinkedIn / resume download
(resume PDF noted in TODO.md).

Done when: all pages build, one H1 each, SEO titles/descriptions written, sitemap includes them.

## Phase 5 — Leads backend (real end-to-end test)
1. migrations/0001_leads.sql: leads (id, name, email, phone, company, service, budget, message,
   ip, created_at, notified_at, ack_sent_at).
2. src/pages/api/leads.ts (`prerender = false`): zod → Turnstile verify → IP rate limit → D1 insert
   → Brevo #1 founder notification → Brevo #2 lead acknowledgement. Each Brevo call wrapped so a
   failure is logged and the lead persists. Typed JSON response.
3. Contact page: form, honeypot, Turnstile widget, inline success/error states. Sticky mobile
   actions (WhatsApp prefill, tel:, Book a call). Cal.com embed lazy-loaded on click only.
4. docs/lead-ops.md: view leads, export CSV, rotate the Brevo key.

Done when: the D1 migration applies locally, a test POST writes a row, and the
founder confirms the email arrived. BREVO_API_KEY set with `wrangler secret put` in prod, never in the repo.

## Phase 6 — Work, Blog, CMS
/work, /work/[slug], /blog, /blog/[slug], Keystatic wiring.
Collections: projects (`concept` boolean → mandatory badge), posts (tags, draft), services,
testimonials. Local mode in dev, GitHub mode in prod via env.
3 useful starter posts (800–1200 words), 3 concept case studies with the badge.
RSS, tag filtering, BlogPosting + BreadcrumbList JSON-LD.

Done when: a post added through Keystatic with zero code changes appears in the feed and sitemap.

## Phase 7 — SEO, a11y, performance (no new features)
- SEO: `<SEO>` on every page, canonical, OG/Twitter, JSON-LD (Organization, Person, Service,
  Breadcrumb, BlogPosting), sitemap, robots, llms.txt.
- A11y: axe-core on every page, fix all violations, WCAG 2.2 AA in both themes, full keyboard
  traversal and focus visibility.
- Perf: Lighthouse mobile on home, work, a blog post; fix until 95/100/100/100. check:budget green.
  No third-party JS before interaction.
- Reduced-motion audit: every animation has a static fallback.

Done when: a table of Lighthouse scores per page and a green check:budget.

## Phase 8 — Docs + launch
docs/launch-checklist.md, in order: Cloudflare Workers project connect → D1 create + migrate (prod) →
`wrangler secret put` BREVO_API_KEY and TURNSTILE_SECRET → Brevo sender verification (SPF/DKIM) →
Turnstile site key → Keystatic GitHub OAuth app → Cloudflare Web Analytics → Search Console +
sitemap. Plus "custom domain later" (buy .dev/.in → add to Cloudflare → update SITE_URL → redeploy)
and free-tier limits. README.md: local dev, CMS editing, adding a case study/post, deployment.
TODO.md: founder photos, project screenshots, resume PDF.

Done when: a non-technical reader could follow the checklist top to bottom.
