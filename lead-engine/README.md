# Lead engine

A small tool that runs next to the website (separately, on its own). It finds businesses that may need software, researches each one with AI, writes a short personal email, and **sends nothing until you approve it**.

```
Google Places / RSS feeds ─► collect ─► enrich (AI) ─► review (web page or Telegram) ─► send (Brevo) ─► follow-ups day 3, day 7
                                                         you approve each one            stop on reply, bounce, unsubscribe
```

It does not touch the website, its database or its Brevo account. Website leads stay in the website's `/admin`.

## Run it on your computer

Python 3.11 or newer.

```powershell
cd lead-engine
py -3.13 -m venv .venv
.venv\Scripts\pip install -e ".[dev]"
copy .env.example .env      # then open .env and fill in what you want to use
.venv\Scripts\python -m lead_engine migrate
.venv\Scripts\python -m lead_engine serve
```

Open http://127.0.0.1:8000/review and sign in with `REVIEW_PASSWORD` (any user name).

Each part can run once by hand too:

| Command | What it does |
|---|---|
| `python -m lead_engine collect-places --city Indore --category clinic` | Search Google Places |
| `python -m lead_engine collect-rss` | Read the feeds for buying-intent posts |
| `python -m lead_engine enrich --limit 5` | Research new leads with AI |
| `python -m lead_engine digest` | Send the Telegram list now |
| `python -m lead_engine send` | Send emails that are due (business hours only) |
| `python -m lead_engine check-replies` | Check the inbox for replies |
| `python -m lead_engine status` | Counts and today's spend |
| `python -m pytest` | Tests |

With Docker (PostgreSQL instead of SQLite): add `POSTGRES_PASSWORD=...` to `.env`, then `docker compose up -d --build`.

## What you need to fill in (`.env`)

Leave anything empty and that part simply stays off.

| Setting | Where to get it | Cost |
|---|---|---|
| `REVIEW_PASSWORD`, `SECRET_KEY` | Make them up (long, random) | Free |
| `LLM_API_KEY` | Google AI Studio (Gemini), or OpenAI / Anthropic | Pay per use; capped by `MAX_DAILY_LLM_USD` (default $1/day) |
| `GOOGLE_PLACES_API_KEY` | Google Cloud → enable "Places API (New)" | **Billing must be on.** Google gives a monthly free allowance; `MAX_DAILY_PLACES_CALLS` (default 20) keeps you inside it. Set a budget alert in Google Cloud too. |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | @BotFather, then @userinfobot | Free |
| `BREVO_API_KEY`, `OUTREACH_FROM_EMAIL`, `OUTREACH_POSTAL_ADDRESS` | A Brevo account on a **separate domain** (see below) | Brevo free tier: 300 emails/day |
| `IMAP_*` | The outreach mailbox, with an app password | Free |
| `WEBHOOK_TOKEN` | Make it up; add `{PUBLIC_URL}/webhooks/brevo?token=...` in Brevo → Transactional → Webhooks (hard bounce, spam, unsubscribed) | Free |

Sending stays switched off until Brevo key, from-address, postal address and `SECRET_KEY` are all set.

**For real sending, `PUBLIC_URL` must be a public https address**, because the unsubscribe link in every email points to it. Options: a small VPS, or a Cloudflare Tunnel to this computer. The review page is password-protected, but keep the password strong.

## Safety rules built in

- **Never sends on its own.** A person presses Approve (web page or Telegram) for each first email. Follow-ups go only to leads you approved.
- **Daily caps** (checked in the database, so two jobs can't both slip past): `MAX_DAILY_EMAILS` (20), `MAX_DAILY_LLM_USD` ($1), `MAX_DAILY_PLACES_CALLS` (20). When a cap is hit, the job stops for the day.
- **Business hours only** (`BUSINESS_HOURS`, Mon–Fri, `BUSINESS_TZ`), with random gaps between emails.
- **Stops at once** on a reply (inbox check every 5 minutes), bounce, spam report, unsubscribe, or your "Stop" button. That address goes on a permanent suppression list.
- **Every email** has a one-click unsubscribe link (also as a `List-Unsubscribe` header) and your postal address.
- **Only published emails.** The research step takes an email address only from the business's own website, prefers one on its own domain, and obeys `robots.txt`. It never guesses addresses.
- **Feed posts are never emailed automatically.** They arrive with no email; you decide whether and how to reply where they posted.
- **Google data is dropped after 30 days** (`PLACES_RETENTION_DAYS`): only the place ID and your own notes are kept, as Google's terms allow.
- **The AI is told** to write three short sentences, make no claims or promises, and offer a free 2-minute video audit. You still read every email before approving it.

## Use a separate domain for outreach

Send cold email from a different domain (for example a second `.in` or `.co` name), with its own Brevo account, SPF, DKIM and DMARC set up. If outreach ever gets reported as spam, the website's own domain and the contact-form emails are not affected. Warm it up: a few emails a day for the first two weeks, then raise `MAX_DAILY_EMAILS` slowly.

## Do's and don'ts (India DPDP Act 2023 and general anti-spam rules)

*This is a practical checklist, not legal advice. If you scale this up, talk to a lawyer.*

Do:
- Email only business addresses the business itself published (info@, contact@, the owner's listed work email).
- Say who you are, why you're writing, and how to stop (the footer does this).
- Honour every "stop" or unsubscribe at once, forever (the suppression list does this).
- Keep only what you need, and delete what you no longer need (Places data is purged after 30 days; delete skipped leads you won't contact).
- If someone asks what you hold about them, or asks you to delete it, do it. `lead_engine.db` is a normal SQLite file.
- Keep volume low and each message personal. Twenty good emails beat two hundred generic ones.

Don't:
- Buy or scrape email lists, or guess addresses (name@domain patterns).
- Email personal Gmail addresses of individuals who didn't publish them for business.
- Use misleading subjects ("Re:" on a first email, fake urgency) or hide who you are.
- Send to anyone outside India without checking their local rules (for example GDPR in the EU/UK, CAN-SPAM in the US, CASL in Canada: Canada needs prior consent for most commercial email).
- Send WhatsApp messages to people who never contacted you. WhatsApp Business rules need opt-in; this tool does not send WhatsApp messages.
- Claim results, certifications or clients you don't have.

## Files

```
lead_engine/
  config.py              settings from .env
  models.py, db.py       tables: leads, outreach_sequences, daily_budget_log, suppressions
  budget.py              daily caps (AI money, emails, Places calls)
  dedupe.py              one lead per business (place ID, website domain, phone)
  collectors/            google_places.py, rss_monitor.py
  workers/enricher.py    reads the website, asks the AI, drafts the email
  workers/sender.py      approval, sending, follow-ups, unsubscribe, bounces
  workers/replies.py     inbox check (read-only)
  approval/web.py        /review page, /u/ unsubscribe, /webhooks/brevo
  approval/telegram.py   morning digest with Approve / Skip buttons, alerts
  scheduler.py           when each job runs
migrations/              database changes (Alembic). Never edit an applied one; add a new file.
tests/                   pytest
```

Notes:
- Telegram is reached with plain HTTPS calls (httpx), so no extra Telegram library is needed.
- The review page is plain HTML forms: no JavaScript, nothing loaded from other sites.
