# TODO — things only the founders can supply or confirm

Nothing here is invented on the site: until a value is real, the site hides it or says less.

## Contact details (Keystatic → Studio settings, or `src/data/studio.json`)
- [ ] Cal.com booking link (create a free Cal.com account and a "30-minute intro call" event)
- [ ] WhatsApp number (international format, digits only)
- [ ] Phone number
- [ ] Email address for enquiries (also the Brevo sender; shown on /contact once set)

Until these are filled in, "Book a call" goes to /contact and the WhatsApp and phone links stay hidden.

## Copy to confirm
- [ ] **"A free call"** (home page, How it works and closing band): is the first call free?
- [ ] **"You agree the price before we start"**: true for every type of work, including contract development?
- [ ] **"Stay around for fixes and changes afterwards"**: is support after launch part of every project? Paid or free?
- [ ] **Tools we build with** (Keystatic → Studio settings): TypeScript, React, Flutter, .NET, Python, PostgreSQL,
      Astro, Cloudflare. I took these from your other projects on this computer. Remove anything you would not
      want a client to hire you for; add anything missing.

- [ ] **Service pages** (`src/content/services/*.md`): read all four. In particular confirm "you own the code,
      accounts and data", "screen designs you approve before we build", NDA signing, and contract billing
      "by the day, week or month".
- [ ] **About page**: "we review each other's work before you see it" and "rates lower than the UK or US".
- [ ] **Principles** (Keystatic → Studio settings): "Everything in writing" and "You own what we build".

- [ ] **Contact page**: "we reply by email, usually within one working day" and "a free 30-minute video call"
      (shown once the Cal.com link is set). Change the wording if either isn't true.

## Lead emails (Phase 5, needed to finish the phase)
- [ ] Brevo account with a verified sender address, and an API key (steps in `docs/lead-ops.md`)
- [ ] The inbox that should receive new enquiries
- [ ] Put both into `.dev.vars` (copy `.dev.vars.example`), send a test enquiry at /contact, and confirm both
      emails arrived. Never paste the API key into chat or commit it.

## About page (Keystatic → Studio settings → Team)
Setting a name also adds you to search engines' structured data (schema.org Person) automatically.
- [ ] Both founders: name, role, two-line bio. The "Who we are" section stays hidden until a name is set.

## Work and blog (Phase 6), please read before launch
- [ ] **Case studies** (`/work`): DukaanOS, PeakCut and Photo Graph, written from each project's README. Check every
      sentence is true and that you're happy to show each project publicly. The DukaanOS pilot shop is not named;
      add it in Keystatic only once the shop agrees in writing.
- [ ] **PeakCut link**: add the public repository URL in Keystatic once it's published.
- [ ] **Screenshots**: add a real cover image to each case study in Keystatic (until then a typographic tile shows).
- [ ] **Blog posts** (`/blog`): read all three. They make no price promises; change anything that doesn't match how
      you work.

## Assets
- [ ] Founder photos (About page, Phase 4)
- [ ] Real project screenshots, once client work can be shown (Work, Phase 6)
- [ ] Resume PDFs for the About page (Phase 4)
- [ ] GitHub and LinkedIn profile URLs (About page, Phase 4)
