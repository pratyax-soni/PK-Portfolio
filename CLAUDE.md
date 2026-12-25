# PK Solutions — Project Rules

Two-person software studio site (India + global clients): marketing + blog + lead capture.
Astro 7 (static + on-demand routes) · Tailwind v4 · Cloudflare Workers/D1 · Brevo email · Keystatic CMS.
The partner editing content is non-technical: anything they might change lives in the CMS, not JSX.

Full brief: `docs/BRIEF.md`. Phase prompts: `docs/PHASES.md`. Read both before starting a phase.

## Business
- Services (founder-approved, Dec 2026): custom web apps, business software/SaaS, APIs and integrations, business
  automation, AI integration (existing AI APIs only, no model training), maintenance and modernization, mobile apps,
  contract dev. Advertised stack: .NET (C#, ASP.NET Core/WebForms/MVC) and PHP (Laravel, CodeIgniter, Zend), React/Vue,
  SQL Server/PostgreSQL/MySQL/MongoDB. Each service lists its own `stack` in the CMS.
- Buyers: non-technical Indian SMB owners and startup founders, plus international clients hiring offshore.
- Positioning: "A senior two-person studio. Design-quality software, shipped fast, at
  freelance-adjacent prices." Trust over hype. No logo, colours, case studies or testimonials exist yet.
- Acceptance: a stranger on a phone understands what we do and can book a call within 10 seconds.

## Stack — do not substitute
- Astro 7 (founder approved moving from the brief's Astro 5, Dec 2026). Static by default; server
  routes opt out with `export const prerender = false`. Adapter: `@astrojs/cloudflare` (v15).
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
- Hosting: Cloudflare Workers with static assets, free tier, on `*.workers.dev` (the v15 adapter targets
  Workers, not Pages). Site URL comes only from `SITE_URL` (.env locally) / astro.config `site`.

## Visual direction
Founder-approved (Dec 2026): a ribit.ai-style landing (structure and scroll motion only; never copy its
wording, logo or assets). Light page top that fades into a dark lower half (`.zone-dark` = dark palette in
both themes; footer always dark). Rounded cards (16px) and panels (24px), soft shadows, black primary
buttons. Real product screenshots everywhere; small HTML "interface cards" only for real features.
Tokens live in `src/styles/tokens.css`: light default (bg #FAFAF9, ink #0B0D10, accent #3550CC), dark
(bg #0B0D10, surface #14171C, ink #F4F4F2, muted #969BA5, accent #7895FF). Fonts: Manrope 500/600 headings,
Inter 400/500 body (@fontsource). Theme toggle light/dark/system, light by default, inline script (no flash).
Liquid glass (founder-approved, Dec 2026): every card, panel, outline button and frame uses the glass tokens in
tokens.css (`--glass-bg`, `--glass-bg-strong`, `.glass` / `.glass-strong` / `.glass-float` in global.css) over soft,
still colour washes (`--washes`). Real `backdrop-filter` blur only on floating parts (header pill, phone pill, menu, toasts, hero note card,
Globe panel on desktop); never on long lists of cards, never over the Globe canvas on touch screens. Text panels and
inputs use the strong glass. Check contrast by hand on glass (axe can't see through it): 4.5:1 worst case, washes
included. `prefers-reduced-transparency` falls back to solid surfaces.
WCAG 2.2 AA in BOTH themes. Visible focus. Skip link. Semantic landmarks. One H1 per page.

## Brand
SVG only: primary lockup (geometric "PK" mark + "PK Solutions" wordmark), icon-only, monochrome,
favicon.svg, apple-touch-icon, 1200×630 OG template. Legible at 16px. Quiet and confident —
no rocket, hexagon or gradient blob. Rationale and rules in `docs/brand.md`.
The mark is defined once in `src/brand/mark.ts`; `pnpm brand` regenerates favicon, Apple icon, OG image
and logo files (dev tools: opentype.js, sharp). Use `<Logo />` from `src/components/brand/` on the site.

## Site map
/ · /services + /services/[slug] (web-apps, business-software, api-integration, automation, ai-integration,
modernization, mobile-apps, freelance-dev) ·
/work + /work/[slug] · /about · /blog + /blog/[slug] (tags, RSS) · /contact ·
/404 · /500 · /sitemap.xml · /robots.txt · /rss.xml · /llms.txt. Everything static except the lead endpoint
(and Keystatic's own routes).

## Home page order
Hero (headline left, product collage right) → Globe (scroll showpiece: tiles gather into a globe, facts panel
rises; canvas redrawn only on scroll) → problems vs outcomes board → dark capability cards (one per service) → centred
5-step timeline → fade to dark → DukaanOS phone band → selected work bento (CMS) → founders → closing CTA
with drifting screenshots + lead form. Facts only: no invented numbers.

## Lead capture
Form: name, email, phone (optional), company, service, budget band, message, honeypot, Turnstile.
POST `/api/leads`: zod → Turnstile verify → IP rate limit → D1 insert `leads` → Brevo founder
notification → Brevo auto-acknowledgement. A Brevo failure is logged; the lead stays saved.
Optional WhatsApp lead alert (Meta Cloud API, off until WHATSAPP_* secrets are set; docs/lead-ops.md).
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
ONE scroll showpiece (the Globe canvas, drawn on scroll, never a loop), plus the founder-approved AI showcase (Dec 2026,
`components/ai/AiShowcase.astro`, home + /services/ai-integration): a hand-projected 3D core on a 2D canvas
(`scripts/core3d.ts`, loaded near the screen, loops only while visible; its three buttons are three scenes: AI core,
Data = live bar chart, Private = padlock in a shield) and a CSS pipeline that animates only
while on screen. Still no WebGL, Three.js or video. Looping animations obey the header Motion switch
(`MotionToggle.astro` → html[data-motion="off"], stored as `pk-motion`) and prefers-reduced-motion.
Micro: max 2 magnetic buttons (whole button moves), underline draw, counters run once. Every `.btn` has a magnetic
label (its text leans toward the mouse, `scripts/tilt.ts`; founder-requested, Dec 2026).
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
- There is no `output: 'hybrid'`. Use the default static output and `prerender = false` per route.
- Server code goes in `src/pages/api/`, never a `functions/` folder (that is Pages-only).
- Cloudflare config is `cloudflare.config.ts`, not wrangler.toml/jsonc: adapter v15 refuses to build
  if a wrangler file exists without it. Bindings (D1, secrets) are declared there.
- Bindings: `import { env } from 'cloudflare:workers'` inside server routes only, never in prerendered
  frontmatter. `Astro.locals.runtime.env` was removed and throws.
- Build output is `.cloudflare/output/v1/workers/default/` (not dist/). check-budget reads it there.
- The adapter auto-adds a `SESSION` KV and an `IMAGES` binding. Revisit before deploy if unused.
- pnpm is v12 with a minimum release age: very new versions are skipped (adapter resolved to
  15.0.0-beta.6). Native build scripts are allowed per package in `pnpm-workspace.yaml`.
- TypeScript stays on 6.x: `@astrojs/check` does not support TypeScript 7 yet.
- New static page → add its path to `src/lib/routes.ts` (feeds the sitemap). Collection pages are automatic.
- React costs ~68 KB gzip on every page that has an island. Today there are none: the theme toggle is a plain
  Astro component with a small script. Add an island only when plain script really can't do it.
- Tailwind v4 has no tailwind.config.js. Tokens go in CSS via `@theme`. Don't create one.
- Keystatic + Cloudflare: GitHub mode needs the OAuth app's callback set to
  `https://<domain>/api/keystatic/github/oauth/callback`. Keystatic's routes must be on-demand.
- Brevo: `sender.email` must be a verified sender or the API returns 400 with a misleading
  message. Log the raw response body on failure.
- D1 config lives in two places: `cloudflare.config.ts` (the site) and `wrangler.jsonc` (only for
  `wrangler d1` commands, which can't read the new config yet). Keep binding, name and ID in step.
  Local D1 lives in `.cloudflare/state`; the `db:*` scripts pass `--persist-to .cloudflare/state`.
- `wrangler --x-new-config` and the `cf` CLI are not usable here yet (`cf` needs Node ≥ 24.22).
- Turnstile and Cal.com load on interaction only (first focus on the form / click). check-budget fails on
  any third-party `<script src>` in the HTML, so keep it that way.
- Lead emails run after the response via `locals.cfContext.waitUntil`; a lead is saved before any email.
- Keystatic local mode can't run inside workerd (its worker build refuses `kind: 'local'`). `pnpm cms`
  runs `astro dev` in Node without the Cloudflare adapter (`PK_CMS=1`). Production uses GitHub mode,
  switched on by `PUBLIC_KEYSTATIC_GITHUB_REPO`. Setup: `docs/cms.md`.
- Keystatic writes empty optional fields as `null`: Astro schemas use `.nullish()`, not `.optional()`.
- Studio settings (contact, team, principles, stack) live in `src/data/studio.json`, read through
  `src/config/studio-data.ts`. Never hard-code those values in components.
- Concept projects always render `<ConceptBadge />`; the wording is fixed.
- View Transitions + React islands: islands remount on navigation. Keep state that must survive
  navigation in localStorage or a store, not component state.
- After a dependency change, the first `pnpm dev` can exit with "file does not exist … deps_ssr" while Vite
  re-optimises. Just start it again.
- Pages build as `/work.html` (`build.format: 'file'`) so Cloudflare serves `/work` with no redirect. Links,
  sitemap and canonical use the no-slash form; get a page's path with `cleanPath(Astro.url.pathname)`.
- CSS is inlined into every page (`inlineStylesheets: 'always'`, ~7 KB gzip). Avoid `:has()` on html/body and
  per-element CSS animations on hidden content: on a phone they cost 100+ ms of main-thread time.
- Every page's meta tags come from `<SEO>` via BaseLayout props; structured data from `src/lib/schema.ts`
  (`ldJson()` escapes `<`). Person data appears only once a founder's name is set in Studio settings.
- Audits run against the built site: `pnpm build`, `pnpm preview --port 4322`, then `pnpm audit:a11y` and
  `pnpm audit:lighthouse`. Lighthouse's CPU slowdown is matched to the machine (this i3 laptop → 2×).
- `wrangler deploy` can't read the adapter's build output on its own ("Missing entry-point"). Deploy with a
  config pointing `main` at `.cloudflare/output/v1/workers/default/bundle/entry.mjs` and `assets` at
  `.../default/assets` (steps in docs/launch-checklist.md). Preview: https://pk-solutions.pk-solutions.workers.dev
- Headings use 'Instrument Serif Fallback' (Georgia resized to match) while the web font loads; all three
  above-the-fold faces are preloaded. A late font with no matched fallback cost 0.09 CLS on the live site.
- Security headers: `public/_headers` (static files) and `src/middleware.ts` (Worker responses) carry the same set;
  change both. The CSP is a per-page `<meta>` from `security.csp` in astro.config.mjs (hashes for inline scripts):
  a new third-party script, font, image host or iframe must be added there or the browser blocks it. `docs/security.md`.
- Keystatic's routes are only built when `PUBLIC_KEYSTATIC_GITHUB_REPO` is set (or in `pnpm cms`); otherwise
  `/keystatic` is a 404 in production. The lead acknowledgement email must never echo the visitor's message.
- Home capability cards follow the services collection (title, order, link). Card text, tech line and sketch are keyed by
  service slug in `Capabilities.astro`; a new service still shows, with its CMS summary. Only Inter 400/500 and Manrope
  500/600 are loaded: never set 600 on body text (the browser fakes bold). No parallax or drifting elements besides the Globe.
- Owner dashboard: `/admin` (on-demand, noindex, no-store), password `ADMIN_PASSWORD` set via `pnpm keys`; session is an
  HMAC-signed cookie (`src/lib/admin.ts`). Visits are counted first-party by `src/scripts/track.ts` → `POST /api/hit` →
  D1 `page_views` (no IP, no cookie, visitor hash changes daily; skipped for bots, DNT/GPC and owner-marked browsers).
  Blocked enquiries go to `blocked`. Owner pages use `<BaseLayout admin>` (no tracking, no phone bar). If counting
  changes, update /privacy too.
- Website chatbot: `ChatWidget.astro` (button + window, on every public page) loads `src/scripts/chat.ts` on first click →
  `POST /api/chat` (`src/lib/chat.ts`). Gemini first, Groq as backup (free keys `GEMINI_API_KEY` / `GROQ_API_KEY` via
  `pnpm keys`; optional `GEMINI_MODEL` / `GROQ_MODEL` when a model is retired). Its knowledge is built from the CMS (services,
  projects, studio settings), so content edits update the bot. History is read from D1 by conversation ID, never taken
  from the browser. A new conversation needs a Turnstile token (shared loader `src/scripts/turnstile.ts`, also used by
  LeadForm). Limits by IP only (not user agent): 30/hour and 60/day per connection, 400/day site-wide; nothing is written
  to D1 once a limit is hit (a flood must not use up the free writes the contact form needs). Chats saved in
  `chat_messages` (no IP/name), deleted after 90 days, shown in /admin (latest 20) and /admin/chats (all, with server-side filters and a small
  hand-written table script: sort, search, paging, CSV with formula-safe cells; no DataTables, it needs jQuery). Bot replies are inserted as text; only our own
  and WhatsApp links become clickable. The chat window is a floating part (real blur allowed). Privacy page covers it.
- Starting prices (founder-approved, Dec 2026) live in Studio settings → `pricing` (studio.json), shown by
  `components/services/Pricing.astro` on /services, /services/ai-integration and /services/automation, and quoted by the
  chatbot. Only those packages have public prices; everything else is "quoted after a call". Change prices in the CMS only.
- The chatbot ends each answer with a `SUGGEST: a | b | c` line; `splitSuggestions()` strips it and the window shows the
  questions as tap-to-send chips (text only). Project tags use `serviceLabel(slug)`, never the raw slug.
- `lead-engine/` is a separate Python app (FastAPI, SQLAlchemy, its own DB, own Brevo account on a separate domain). It never
  touches the website, D1 or the site's Brevo key. It never sends an email a person did not approve. Setup and rules: lead-engine/README.md.
- Home hero in 3D (founder-requested, Dec 2026, "a website from 2080"): `Hero.astro` + `scripts/hero3d.ts`. CSS 3D only. The screenshots
  are slabs; their real parts (product cards, bill, menu, listed as cuts in Hero.astro) are the SAME picture file cropped, so nothing
  extra downloads: keep src/srcset/sizes identical. New screenshot → re-measure the cuts. It turns with the mouse, opens when PK Buddy scans
  it (`pkb:scan`), ripples on click, and flies apart on scroll into the Globe. Labels must be true of what the screenshot shows.
- "See an app for your business" (founder-approved, Dec 2026): `home/TryIt.astro` (form + text result) → `scripts/sketch.ts` (loaded on first touch)
  → `POST /api/sketch` (`src/lib/sketch.ts`: prompt, limits, `readSketch()` cleaning) → fills `home/SampleScreen.astro` in the 3D hero with
  textContent only. Same AI keys as the chatbot. Turnstile on EVERY request; limits per connection 6/hour, 15/day, site 120/day, and each one
  counts toward the chatbot's 400/day. Saved in `chat_messages` as "[Sample app] …" (seen in /admin/chats, deleted after 90 days). Example
  buttons and every AI failure use the ready-made samples in `scripts/sketch-samples.ts`. Must always say it is a sample with invented numbers.
  "I want this" copies the idea into the contact form; it never sends anything. 3D scene and PK Buddy follow the `pk:build` event.
- Pointer tilt (`scripts/tilt.ts`, `data-tilt`): the capability cards lean toward the mouse via the CSS `rotate`
  property (adds to reveal transforms), with `[data-spot]` lights moved by transform. Mouse only; off with reduced motion or the
  Motion switch. It is interaction, not drift: keep it to these cards.
- Founder-requested (Dec 2026): a curl-noise flow field behind every page (`scripts/curl.ts`, 2D canvas `canvas[data-flowfield]`:
  one fixed in BaseLayout, plus a sticky one in each dark zone that paints its own background — home lower half, footer;
  not on owner pages). Loaded after page load + idle, each runs only on screen, 30 fps and fewer lines on phones, still
  picture with reduced motion / Motion off. Keep its lines faint (text contrast). It is the one drifting element besides
  the Globe. The problems board story repeats while on screen (founder-requested), paused by the Motion switch.
- Scroll colours (founder-requested, Dec 2026): `layout/Sky.astro` + `scripts/sky.ts` cross-fade still background scenes
  (opacity only, tied to scroll, never a loop) under the flow field on every public page. Home: one scene per section, in
  section order, with a second stack behind the dark half (`.sky-host`); a new home section needs a scene in the list. Other
  pages: one scene per ~1.5 screens. Colours are `--sky-*` in tokens.css: check 4.5:1 by hand for muted and accent text if
  they get stronger. Reduced motion, Motion off or no script: the still `--washes`.
- Ask us buddy (founder-requested, Dec 2026, `scripts/chat-buddy.ts`): every 14–26 s (max 10 a page) the chat button hops,
  wiggles, looks around or spins, or a small face peeks in from the top or right edge with a short line; a click opens the
  chat. Only while the chat is closed and the tab visible; none with reduced motion or Motion off.
  PK Buddy (founder-requested, Dec 2026): a 3D robot (blue head with a dark screen face, white body with the PK mark, orange
  antenna, boots), ~140px tall on desktop, ~100px on phones. A real 3D model pre-rendered from 55 head angles: `scripts/mascot/render.py`
  (Python + numpy, ~6 min; `--body` redraws only the body, 30 s) → `scripts/mascot/pack.mjs` → `public/pk-bot.webp` (~200 KB, loaded when idle). `scripts/pk-bot.ts`
  draws him on a 2D canvas, with eyes, mouth and arm live, only while something changes; its camera numbers must match
  render.py. `chat-buddy.ts` runs his states (away, peek, idle, greeting, wave, point, interacting, chat-open, return) and naps
  after 2 min without input. He is a LIVE companion, not an idle animation
  (founder, Dec 2026: "idle-only movement is 2015, I want a website from 2080"): every scroll, hover, click and keystroke must get
  an answer at once. `follow()` in chat-buddy.ts: scrolling carries him along the nearest edge, then he flies to what is being read;
  he goes to what the mouse points at and reads it with a hologram cone (`createHolo`); a click makes him jump; he stands beside a
  form field and nods while you type. Only when left alone for ~4 s does he wander (`roam`, `ACTS`). Flight is a spring with a goal
  that can change in mid-air (`scripts/pk-flight.ts`; runs only while he moves). `scripts/pk-roam.ts` picks landing places: never on
  a button, field or text link, little text covered, away from the mouse; on a card that is one big link clicks pass through him.
  Home is on top of Ask us: the phone menu, the chat, a field on a phone and Motion off send him there (`goHome`). No bubbles
  while out on phones. The flow field answers too (`curl.ts`): it streams with the scroll, rings from clicks, parts behind him.
  His button clicks Ask us. One bubble at a time; intro lines once per visit. Still with reduced motion / Motion
  off. If the pictures fail, the small face peeks instead. No WebGL, Rive or React for him. Idea from
  page-mascot (MIT, Kamran Ahmed); model and code are ours. The chat code (chat.ts, /api/chat) knows nothing about him. Holographic foil on the capability cards is CSS only (no WebGL). The two magnetic buttons
  (`data-magnetic`) are the hero's "Explore our work" and the contact section's "Start a project": the limit is used.
