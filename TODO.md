# TODO — things only the founders can supply or confirm

Nothing here is invented on the site: until a value is real, the site hides it or says less.

## Contact details (`src/config/site.ts` → `contact`)
- [ ] Cal.com booking link (create a free Cal.com account and a "30-minute intro call" event)
- [ ] WhatsApp number (international format, digits only)
- [ ] Phone number
- [ ] Email address for enquiries (also needed as the Brevo sender in Phase 5)

Until these are filled in, "Book a call" goes to /contact and the WhatsApp and phone links stay hidden.

## Copy to confirm
- [ ] **"A free call"** (home page, How it works and closing band): is the first call free?
- [ ] **"You agree the price before we start"**: true for every type of work, including contract development?
- [ ] **"Stay around for fixes and changes afterwards"**: is support after launch part of every project? Paid or free?
- [ ] **Tools we build with** (`src/config/site.ts` → `stack`): TypeScript, React, Flutter, .NET, Python, PostgreSQL,
      Astro, Cloudflare. I took these from your other projects on this computer. Remove anything you would not
      want a client to hire you for; add anything missing.

- [ ] **Service pages** (`src/content/services/*.md`): read all four. In particular confirm "you own the code,
      accounts and data", "screen designs you approve before we build", NDA signing, and contract billing
      "by the day, week or month".
- [ ] **About page**: "we review each other's work before you see it" and "rates lower than the UK or US".
- [ ] **Principles** (`src/config/studio.ts`): "Everything in writing" and "You own what we build".

## About page (`src/config/studio.ts` → `team`)
- [ ] Both founders: name, role, two-line bio. The "Who we are" section stays hidden until a name is set.

## Assets
- [ ] Founder photos (About page, Phase 4)
- [ ] Real project screenshots, once client work can be shown (Work, Phase 6)
- [ ] Resume PDFs for the About page (Phase 4)
- [ ] GitHub and LinkedIn profile URLs (About page, Phase 4)
