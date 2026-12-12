# PK Solutions — Project Rules

Two-person software studio site (India + global clients): marketing + blog + lead capture.
Astro 5 (static + on-demand routes) · Tailwind v4 · Cloudflare Pages/D1 · Brevo email · Keystatic CMS.
The partner editing content is non-technical: anything they might change lives in the CMS, not JSX.

Full brief: `docs/BRIEF.md`. Phase prompts: `docs/PHASES.md`. Read both before starting a phase.

## Business
- Services: web apps, mobile apps, business automation, contract/freelance dev.
- Buyers: non-technical Indian SMB owners and startup founders, plus international clients hiring offshore.
- Positioning: "A senior two-person studio. Design-quality software, shipped fast, at
  freelance-adjacent prices." Trust over hype. No logo, colours, case studies or testimonials exist yet.
- Acceptance: a stranger on a phone understands what we do and can book a call within 10 seconds.

## Stack — do not substitute
- Astro 5. Static by default; server routes opt out with `export const prerender = false`
  (Astro 5 removed `output: 'hybrid'`; this is the same behaviour). Adapter: `@astrojs/cloudflare`.
- Islands only where interaction is needed (React via @astrojs/react). No global JS framework.
- Tailwind v4 with CSS-variable tokens in `src/styles/tokens.css`, mapped via `@theme`.
- Server endpoints: Astro API routes in `src/pages/api/*.ts`, built into the Worker by the adapter.
- DB: Cloudflare D1 (`DB` binding). SQL migrations in `migrations/`, numbered.
- Email: **Brevo REST API** (`https://api.brevo.com/v3/smtp/email`), key in `BREVO_API_KEY`.
  Never introduce Resend, SendGrid or nodemailer. Brevo free tier = 300 emails/day.
- Spam: honeypot + Cloudflare Turnstile (`TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET`).
- CMS: Keystatic — local mode in dev, GitHub mode in prod. Collections: projects, posts, services, testimonials.
- Analytics: Cloudflare Web Analytics behind `src/lib/analytics.ts` only.
- Booking: Cal.com embed, loaded only on interaction.
- pnpm + TypeScript strict + ESLint + Prettier. No jQuery, Bootstrap, UI kit, Three.js or Spline.
- Hosting: Cloudflare Pages on `*.pages.dev`. Site URL comes only from `SITE_URL` / astro.config `site`.

## Visual direction
Editorial minimalism (reference: herasymenkox.com) warmed up for SMB buyers. Translate its
restraint; do not copy its layout. Not a hacker site, not a generic SaaS template.
Type carries the page. One idea per viewport. Numbered section nav (01 Work · 02 Services · 03 About)
in header and footer. Hairline rules over card borders. Asymmetric left-aligned grids, never
centred-everything.

Tokens (light | dark):
bg #FAF9F6 | #111110 · surface #FFFFFF | #1A1A18 · ink #141413 | #F2F1EC
muted #6B6B66 | #9C9A93 · hairline #E5E3DD | #2A2A27 · primary #1A1A1A | #F2F1EC
accent #C2410C | #FB923C · success #15803D
Radius 8px inputs / 12px cards. 8px spacing scale. Section padding clamp(5rem, 10vw, 10rem).
Max width 1240px, prose 66ch.
Fonts: Instrument Serif (headings, leading 1.05–1.1) + Inter (body, 1.6), self-hosted via
@fontsource. Max 2 families, 4 weights. Fluid clamp() scale, ratio 1.25.
Theme toggle: light/dark/system, persisted, inline blocking script (no flash).
WCAG 2.2 AA in BOTH themes. Visible focus. Skip link. Semantic landmarks. One H1 per page.

## Brand
SVG only: primary lockup (geometric "PK" mark + "PK Solutions" wordmark), icon-only, monochrome,
favicon.svg, apple-touch-icon, 1200×630 OG template. Legible at 16px. Quiet and confident —
no rocket, hexagon or gradient blob. Rationale and rules in `docs/brand.md`.

## Site map
/ · /services + /services/[slug] (web-apps, mobile-apps, automation, freelance-dev) ·
/work + /work/[slug] · /about · /blog + /blog/[slug] (tags, RSS) · /contact ·
/404 · /500 · /sitemap.xml · /robots.txt · /rss.xml · /llms.txt. Everything static except the lead endpoint
(and Keystatic's own routes).

## Home page order
Hero (oversized serif, pain-first promise, one sub-line naming India + global + 4 services,
"Book a call →" and "See work" text links, hairline below) → 01/02/03 index strip → services as
numbered rows (outcome, not jargon) → how it works (4-step timeline) → featured work (3, asymmetric,
CMS) → why two people + 3 principles → testimonials (hidden when empty) → latest 3 posts →
final CTA band (Cal.com, WhatsApp, phone).

## Lead capture
Form: name, email, phone (optional), company, service, budget band, message, honeypot, Turnstile.
POST `/api/leads`: zod → Turnstile verify → IP rate limit → D1 insert `leads` → Brevo founder
notification → Brevo auto-acknowledgement. A Brevo failure is logged; the lead stays saved.
Return typed JSON. Sticky mobile actions: WhatsApp (wa.me prefill), tel:, Book a call.

## Content
- Voice: plain English, short sentences, "what's in it for the client" in every section.
  Readable by an Indian SMB owner, natural to a global reader.
- Banned words: synergy, cutting-edge, revolutionize, and similar buzzwords.
- Starter content: 3 useful blog posts (800–1200 words), 3 concept case studies.
- Do not claim certifications, compliance or guarantees we cannot back.

## Hard rules
- NEVER fabricate clients, logos, testimonials, metrics, review counts or case studies. Empty CMS →
  designed empty state. Concept projects carry a visible "Concept — built by us to demo our
  approach" badge. Never imply a real client.
- NEVER write lorem ipsum.
- No secrets in code. `.env.example` + `wrangler.toml` for bindings; `wrangler secret put` in prod.
- Don't hardcode the domain.
- Don't add a dependency without asking. Budget: initial JS < 120KB gzip.
- Don't edit an applied file in `migrations/` — add a new numbered file.
- No paid service may be required to launch. Document free-tier limits (Cloudflare, Brevo).

## SEO
Reusable `<SEO>` component: title, description, canonical, OG, Twitter on every page.
JSON-LD: Organization, Person, Service, BreadcrumbList, BlogPosting, FAQPage on service pages.
Target phrases: web app development India · freelance app developer India · business automation
for small business India · hire React developer India · custom software studio India.
Content server-rendered; clean slugs; descriptive internal links; local-intent pages easy to add.

## Motion
Motion One (`motion` package) for reveal/stagger via IntersectionObserver. Lenis smooth scroll,
desktop only (not installed yet — ask before adding). View Transitions with graceful degradation.
ONE hero showpiece only (typographic mask reveal or drifting grain). No WebGL, video or canvas loop.
Micro: max 2 magnetic links, underline draw, counters run once.
Transform + opacity only. Every animation has a `prefers-reduced-motion` static fallback.

## Performance gate
LCP < 2.0s (4G) · CLS < 0.05 · INP < 200ms · Lighthouse mobile 95/100/100/100.
`pnpm check:budget` must pass before a phase is called done. No third-party JS before interaction.
Images: Astro `<Image>`, AVIF/WebP, explicit dimensions, lazy below fold, hero eager +
fetchpriority=high. Test at 360/390/768/1024/1440px.

## Workflow
Work in phases (`docs/PHASES.md`). Build order: tokens + layout shell → hero (show it first) →
services → contact + Brevo → work/blog/CMS → about → SEO → performance → docs.
End of every phase: `pnpm astro check`, `pnpm build`, `pnpm check:budget`; fix errors; summarise
what changed and STOP for review. Do not start the next phase.
Prefer small diffs. About to create more than 6 new files → propose the plan first.
Explain before writing anything that touches D1 or Brevo.

## Deliverables to keep current
README.md · .env.example · wrangler.toml · docs/launch-checklist.md (incl. "custom domain later":
buy domain → add to Cloudflare → update SITE_URL → redeploy) · docs/brand.md · docs/lead-ops.md ·
TODO.md (founder photos, project screenshots, resume PDF).

## Known traps (append as encountered)
- Astro 5 has no `output: 'hybrid'`. Use the default static output and `prerender = false` per route.
- With the Cloudflare adapter the site ships as `_worker.js`, and Pages then ignores a `functions/`
  folder. Put server code in `src/pages/api/`, not `functions/`.
- Bindings: read D1 and secrets from `Astro.locals.runtime.env` inside server routes only, never in
  prerendered frontmatter. Enable the adapter's `platformProxy` so `astro dev` gets local bindings.
- Tailwind v4 has no tailwind.config.js. Tokens go in CSS via `@theme`. Don't create one.
- Keystatic + Cloudflare: GitHub mode needs the OAuth app's callback set to
  `https://<domain>/api/keystatic/github/oauth/callback`. Keystatic's routes must be on-demand.
- Brevo: `sender.email` must be a verified sender or the API returns 400 with a misleading
  message. Log the raw response body on failure.
- View Transitions + React islands: islands remount on navigation. Keep state that must survive
  navigation in localStorage or a store, not component state.
