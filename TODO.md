# TODO — things only the founders can supply or confirm

Nothing on the site is invented: until a value is real, the site hides it or says less.
Most of these are edited in `src/data/studio.json` (or Keystatic → Studio settings once the CMS is live).

## Before launch
- [ ] **Founder profiles** (`team` in studio.json): a role and a two-line bio for Pratyaksh and Khyati, and a photo
      each. Until then the home page and About show initials.
- [ ] **Contact details** (`contact` in studio.json):
  - [ ] a public enquiry email (shown on /contact, the footer and the privacy notice once set)
  - [ ] a phone number (optional)
  - [ ] a Cal.com link for "Book a call" (free account, "30-minute intro call" event). Until then the button goes
        to /contact.
- [ ] **Promises on the site — confirm each is true, or tell us the right wording:**
  - [ ] the first call is free
  - [ ] the price is agreed in writing before work starts, for every kind of work
  - [ ] fixes and changes after launch (paid or free? for how long?) — see "Support terms" below
  - [ ] "you own the code, accounts and data"; "screen designs you approve before we build"; NDA on request
  - [ ] contract work billed "by the day, week or month"
  - [ ] "we reply by email, usually within one working day"
  - [ ] About: "we review each other's work before you see it" and "rates lower than the UK or US"
- [ ] **Read the three project write-ups** (`/work`). Checked against the code on 13 Dec 2026: DukaanOS's progress
      note and Photo Graph's phone-access sentence were updated. Confirm you're happy to show all three publicly.
- [ ] **Read the three blog posts** (`/blog`).
- [ ] **Privacy notice and terms** (`/privacy`, `/terms`): read both. Not legal advice. Decide how long enquiries
      that don't become projects are kept (suggestion: 24 months) and we'll add it to the notice.

## Credibility
- [ ] **Support terms**: what happens after launch (bug-fix period, monthly maintenance, response times, price).
      Once decided, we add a section to the service pages.
- [ ] **Demo videos**: a 30–60 second screen recording of DukaanOS billing (offline then back online) and of
      PeakCut making a clip. Record with sample data only. Keep them short and under ~5 MB, or host them on
      YouTube (the site loads a YouTube player only when clicked; the CSP needs the host added).
- [ ] **Links**: GitHub and LinkedIn for each founder, a LinkedIn company page if you make one, and PeakCut's
      public repository URL once it's published.
- [ ] **Resume PDFs** for the About page (optional).
- [ ] **Real project screenshots** once client work can be shown, with the client's written permission.

## Later
- [ ] **Own domain** (the only paid step, ~₹800–1,200/year): then email from your own address with DKIM/DMARC
      (fixes Brevo's "freemail" warning and spam-folder risk), Cloudflare WAF/Bot Fight Mode, and Cloudflare
      Web Analytics (cookie-free; needs the beacon token from the dashboard). Steps: `docs/launch-checklist.md`.
- [ ] **Push the code to GitHub**, then set up Keystatic's GitHub mode so content can be edited in the browser
      (`docs/cms.md`).

## Done
- [x] WhatsApp number (919587012063)
- [x] Brevo sender verified (yoyogoldy870@gmail.com), API key and Turnstile keys uploaded
- [x] Live enquiry test on 13 Dec 2026: saved, both emails sent and received
- [x] Home page capabilities match the four services
- [x] Privacy notice and terms pages
