# PK Solutions — Founder brief

The original brief. CLAUDE.md holds the rules distilled from it; where they differ, CLAUDE.md
"Known traps" carries the technical corrections (Astro 5 output mode, `src/pages/api/` not `functions/`).

## Role
Senior product designer + front-end architect. Build a production-grade, single-repo marketing
site + blog + lead-capture backend for "PK Solutions", a two-person software studio based in
India serving clients in India and globally.

## Business context
- Services: web apps, mobile apps, business automation, contract/freelance dev.
- Buyers: small business owners and startup founders (non-technical) in India, plus remote
  international clients evaluating offshore devs.
- Positioning: "A senior two-person studio. Design-quality software, shipped fast, at
  freelance-adjacent prices." Trust > hype.
- No existing logo, brand colours, case studies or testimonials. We design the identity AND build the site.

## Visual direction
Reference: herasymenkox.com — extreme minimalism, editorial typography-driven layout, generous
whitespace, numbered navigation ("01 / 02 / 03"), large type as the main visual, quiet confidence,
almost no decorative chrome. Sparse, deliberate content.
Adopt that skeleton but warm it up for non-technical SMB buyers: slightly softer edges, a hint of
colour in the accent, approachable tone. Do not copy its layout; translate its restraint.
Result: "an editorial portfolio that a small-business owner feels comfortable hiring."

## Stack
Astro 5 (static pages + server endpoints) · React islands only where needed · Tailwind v4 with a
CSS-variable token layer · Cloudflare Pages + Workers · D1 for leads (+ optional newsletter) ·
Brevo REST API for founder notification and lead acknowledgement (key as Worker secret, no Resend) ·
Keystatic (GitHub mode in prod) for posts, services, projects, testimonials · Cloudflare Web
Analytics behind one abstraction file · pnpm, TypeScript strict, ESLint, Prettier.
Free `*.pages.dev` subdomain first; site URL from one env var/config.
No jQuery, Bootstrap, heavy UI kit, Three.js/Spline in the initial bundle.

## Design system
Minimal editorial skeleton, warm approachable surface: "quiet confidence, human warmth."
- One idea per viewport. Massive whitespace. Type carries the page.
- Numbered section nav ("01 Work · 02 Services · 03 About") in header and footer.
- Asymmetric, left-aligned grids. Thin hairline rules instead of card borders.
- Tokens, type, radii, spacing, widths: see CLAUDE.md.
- Accessibility: WCAG 2.2 AA both themes, visible focus, landmarks, skip link, alt text, keyboard everything.

## Brand / logo
SVG only: primary lockup ("PK" monogram in a simple geometric mark + "PK Solutions" wordmark),
icon-only, monochrome, favicon.svg, apple-touch-icon, 1200×630 OG template. Legible at 16px.
2-paragraph brand rationale. Quiet and confident — not a startup rocket or hexagon.

## Home page sections
1. Hero: oversized serif headline stating the promise, pain-first (e.g. "Software that removes the
   boring part of your business"); one quiet sub-line naming India + global + the four services;
   text links "Book a call →" and "See work". No big illustration. Hairline below.
2. Numbered index strip: Work · Services · About as large text links with arrows.
3. Services: editorial list, numbered rows, one-line outcome (not jargon), right-arrow link. Not cards.
4. How it works: 4 steps, minimal horizontal numbered timeline.
5. Featured work: 3 large thumbnails, asymmetric grid, from CMS. If empty, a "Concept projects"
   state labelled "Concept — built by us to demo our approach". Never imply a real client.
6. Why two people: short editorial paragraph + 3 principles.
7. Testimonials: CMS-driven, hidden when there are none.
8. Blog teaser: latest 3 posts, minimal list.
9. Final CTA band: large serif line + Cal.com booking, WhatsApp, phone links.

## Contact / lead capture
- Form: name, email, phone (optional), company, service (select), budget band, message,
  honeypot + Cloudflare Turnstile.
- POST handler: zod validation, IP rate limit, D1 insert `leads`, then two Brevo calls:
  (a) founder notification, (b) lead acknowledgement. Brevo failure handled gracefully
  (lead saved, error logged).
- Sticky mobile-safe floating actions: WhatsApp (wa.me prefill), tel:, Book a call.
- Cal.com inline embed loaded only on interaction.
- D1 migration SQL + seed script + docs/lead-ops.md (view/export leads as CSV).

## Content
Draft all copy: headlines, service descriptions, about, FAQ, blog posts, meta descriptions.
Plain English, no buzzwords, short sentences, "what's in it for the client" everywhere. Readable by
an Indian SMB owner, globally natural. No fabricated client names, logos, metrics or testimonials.
3 starter blog posts (800–1200 words, genuinely useful) and 3 concept case studies with honest badges.

## SEO
Per-page title/description/canonical/OG/Twitter via a reusable `<SEO>` component. JSON-LD:
Organization, Person, Service, BreadcrumbList, BlogPosting. Keywords listed in CLAUDE.md. Leave
local-intent pages easy to add. Exactly one H1 per page, semantic headings, descriptive internal
links, clean slugs, server-rendered content.

## Animation (moderate + one showpiece)
Motion One for reveal/stagger (IntersectionObserver). Lenis smooth scroll, desktop only.
One showpiece in the hero only: slow abstract typographic mask reveal or soft drifting grain.
No WebGL, video or canvas loop. Micro: magnetic text links (2 max), underline draw, counters once.
Transform/opacity only. Full prefers-reduced-motion static fallback. View Transitions with degradation.

## Performance budget (check script fails the build)
Initial JS < 120KB gzip · LCP < 2.0s on 4G · CLS < 0.05 · INP < 200ms · Lighthouse mobile
95/100/100/100 · Astro `<Image>`, AVIF/WebP, explicit dimensions, lazy below fold, hero eager + high priority.

## Deliverables
1. Full repo + README (local dev, CMS editing, adding a case study/post, deployment).
2. .env.example + wrangler.toml (D1 binding, BREVO_API_KEY, Turnstile keys, SITE_URL).
3. docs/launch-checklist.md: Pages connect → D1 create/migrate → Brevo key + sender verification
   (SPF/DKIM) → Turnstile → Keystatic GitHub OAuth → analytics → Search Console + sitemap,
   plus "custom domain later".
4. docs/brand.md (logo files, colours, fonts, voice).
5. TODO.md for real founder photos and real project screenshots.

## Constraints
No paid services required to launch; document free-tier limits (Cloudflare, Brevo 300/day).
No lorem ipsum. No invented clients/logos/review counts/stats. Mobile-first; test
360/390/768/1024/1440px. Anything the non-technical partner might change lives in CMS.

## Acceptance criteria
- A stranger on a phone understands what PK Solutions does and can book a call within 10 seconds.
- Zero console errors, zero broken links, fully keyboard-navigable.
- A test lead lands in D1 AND arrives by Brevo email to the founder.
- All Lighthouse + JS budget targets met.
- Adding a blog post/case study requires only CMS clicks.
