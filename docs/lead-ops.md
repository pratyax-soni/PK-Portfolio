# Lead operations

How enquiries from the contact form are stored, emailed and exported. Commands run from the project
folder. `--remote` means the live database; anything else is your local copy.

## What happens when someone sends the form

1. The browser checks the fields, then gets a Cloudflare Turnstile token (loaded only once the visitor
   touches the form; usually invisible).
2. `POST /api/leads` (`src/pages/api/leads.ts`) checks everything again on the server:
   fields → honeypot → Turnstile → rate limit (5 per hour per connection) → saves the lead in D1.
3. Only after the lead is saved, two emails go out through Brevo:
   - to you (`LEAD_NOTIFY_EMAIL`), with **Reply-To set to the visitor**, so pressing Reply answers them;
   - to the visitor, a short "we have your message" with a copy of what they wrote.
4. If an email fails, the lead is still saved. The failure is logged and written to the lead's
   `email_error` column.

Privacy: the visitor's IP address is never stored. The `ip_hash` column holds a salted SHA-256 of it,
used only for the rate limit. Bots that fill the hidden honeypot field get a normal "thanks" and nothing
is stored.

## The `leads` table

| Column | Meaning |
| --- | --- |
| `id`, `created_at` | Number and time (UTC) |
| `name`, `email`, `phone`, `company` | As typed (phone and company optional) |
| `service` | `web-apps`, `mobile-apps`, `automation`, `freelance-dev` or `not-sure` |
| `message` | What they wrote |
| `notified_at` | When your notification email was accepted by Brevo (empty = not sent) |
| `ack_sent_at` | When their acknowledgement was accepted by Brevo (empty = not sent) |
| `email_error` | Why an email failed, if it did |
| `submission_id`, `ip_hash`, `user_agent` | Duplicate protection and spam control |

## View leads

```powershell
pnpm wrangler d1 execute DB --remote --command "SELECT id, created_at, name, email, service FROM leads ORDER BY id DESC LIMIT 20"
```

Leads whose emails failed (check these by hand and reply yourself):

```powershell
pnpm wrangler d1 execute DB --remote --command "SELECT id, created_at, name, email, email_error FROM leads WHERE notified_at IS NULL OR ack_sent_at IS NULL"
```

Or open the Cloudflare dashboard → Storage & databases → D1 → `pk-solutions-leads` → Console, and run the
same SQL there.

## Export to CSV (Excel / Google Sheets)

```powershell
pnpm leads:export --remote
```

This writes `leads-YYYY-MM-DD.csv` in the project folder. It is git-ignored because it contains personal
data: don't put it on shared drives, and delete it when you're done. Cells that a spreadsheet would run as a
formula (starting with `=`, `+`, `-`, `@`) get a leading `'`, which is why phone numbers show as `'+91…`.

Locally (`pnpm leads:export` without `--remote`) it exports your dev database.

## Delete a lead (someone asks you to remove their data)

```powershell
pnpm wrangler d1 execute DB --remote --command "DELETE FROM leads WHERE email = 'person@example.com'"
```

Also delete the notification email from your inbox and from Brevo's logs (Brevo → Transactional → Logs).

## Rotate the Brevo API key

Do this if the key may have leaked, when someone with access leaves, or once a year.

1. Brevo → your name (top right) → **SMTP & API** → **API keys** → **Generate a new API key**. Copy it.
2. Put it in production:
   ```powershell
   pnpm wrangler secret put BREVO_API_KEY
   ```
   Paste the key when asked. It is stored encrypted in Cloudflare, never in the repo, and takes effect
   within seconds (wrangler deploys a new version for you).
3. Send a test enquiry from the live contact form and check both emails arrive.
4. Back in Brevo, **delete the old key**.

The same command updates the other secrets: `BREVO_SENDER_EMAIL`, `LEAD_NOTIFY_EMAIL`, `TURNSTILE_SECRET`,
`IP_HASH_SALT`. Changing `IP_HASH_SALT` only resets the rate-limit history.

## Free-tier limits

| Service | Free limit | What happens at the limit |
| --- | --- | --- |
| Brevo | 300 emails per day (each lead uses 2, so about 150 leads/day) | Emails fail and are recorded in `email_error`; leads are still saved |
| Cloudflare D1 | 5 GB storage, 5 million rows read and 100,000 rows written per day | Writes fail; the form shows "something went wrong on our side" |
| Cloudflare Workers | 100,000 requests per day | Requests fail until the next day (UTC) |
| Turnstile | Free, no request limit for standard use | — |

## Brevo setup (once)

1. Create a free Brevo account.
2. **Senders, domains & dedicated IPs → Senders**: add and verify the address you send from (for example
   `hello@yourdomain.com`; until you have a domain, a Gmail address works but lands in spam more often).
   This is `BREVO_SENDER_EMAIL`. Brevo rejects mail from an unverified sender with a misleading 400 error.
3. Once you own a domain, authenticate it in the same screen (DKIM and DMARC records in Cloudflare DNS)
   so emails don't land in spam.
4. Generate an API key (see above) and set the secrets.

## Local development

```powershell
Copy-Item .dev.vars.example .dev.vars   # once; fill in Brevo values to send real emails locally
pnpm db:migrate:local                   # once, and after adding a migration
pnpm db:seed:local                      # optional: three fake leads
pnpm dev
```

Without Brevo values, local leads are saved and `email_error` explains that email is not configured.
The example Turnstile keys are Cloudflare's published test keys, which always pass.

## Changing the table

Never edit `migrations/0001_leads.sql` once it has been applied. Add `migrations/0002_<what>.sql`, then run
`pnpm db:migrate:local` and, when deploying, `pnpm db:migrate:remote`.

## WhatsApp

There are two separate WhatsApp features.

### 1. "WhatsApp us" button (free)

Visitors tap it and WhatsApp opens a chat with your number, with a message already written; they press send.
It appears in the footer, the contact page and the phone action bar once a number is set:
Keystatic → Studio settings → Contact details → **WhatsApp number** (digits only with country code,
e.g. `919876543210`). Empty = the button is hidden everywhere.

### 2. WhatsApp alert for each new lead (optional, Meta account needed)

After a lead is saved, the site can also send the founders a WhatsApp message through Meta's WhatsApp
Cloud API. It is off until the settings below are set. A failure is logged and stored on the lead
(`email_error`, prefixed `whatsapp:`); the lead itself is never lost.

What you need, all in Meta's WhatsApp Manager (business.facebook.com):

1. A Meta Business account with a WhatsApp Business account, and a **sender phone number** that is not
   already registered on the WhatsApp app (Meta's free test number works for trying it out).
2. A message template named `new_lead` (category **Utility**, language **English**) whose body has three
   values in this order, for example:
   `New enquiry from {{1}} about {{2}}. Their email: {{3}}. Full details are in your inbox.`
   Wait until Meta approves it.
3. A **permanent access token**: Business settings → System users → add one → generate a token with
   `whatsapp_business_messaging` permission.
4. The sender's **Phone number ID** (WhatsApp Manager → API setup).

Then set them (locally in `.dev.vars`, in production with `pnpm wrangler secret put NAME`):

| Name | Value |
| --- | --- |
| `WHATSAPP_TOKEN` | the permanent token |
| `WHATSAPP_PHONE_NUMBER_ID` | the sender's phone number ID |
| `WHATSAPP_NOTIFY_TO` | the number that receives alerts, digits only with country code |
| `WHATSAPP_TEMPLATE` | optional; template name if not `new_lead` |

Cost: messages the business starts use a template and Meta charges per message for most categories
(utility messages in India cost a few paise to about a rupee each; check Meta's current pricing page).
The site works the same without this feature.

## Dashboard (/admin)

Open `/admin` on the live site and sign in with the dashboard password. It shows visitors (today, 7/30/90 days, per
page, source, country, device), every enquiry with its email status, Brevo's sending report and the spam that was
stopped. Dates are India time.

- Set or change the password: put `ADMIN_PASSWORD=` (10+ characters) in `keys.local.env`, then `pnpm keys`.
  Changing it signs out every browser. Five wrong tries lock that connection for 15 minutes.
- Your own visits: the dashboard marks your browser as "don't count me" (a checkbox on the page). Do this once on
  each browser you use.
- Visits are counted without cookies or IP addresses (see the privacy page). Free D1 tier: 100,000 writes a day.

## Website chatbot

The "Ask us" button on every page opens an AI assistant that answers from the site's own content (services,
projects, studio settings). It uses free AI keys: Google Gemini first, Groq as a backup.

- Turn it on: fill `GEMINI_API_KEY` (https://aistudio.google.com/apikey) and/or `GROQ_API_KEY`
  (https://console.groq.com/keys) in `keys.local.env`, then `pnpm keys`. With no key, the chat replies with your
  WhatsApp and the contact form.
- Free limits: Gemini's and Groq's free tiers allow far more than the site's own cap (400 questions a day, 20 per
  visitor per hour). Over the cap, the chat points people to WhatsApp.
- If answers stop and the dashboard says "Both AI services failed", a model may have been retired: set
  `GEMINI_MODEL` (one ID or a comma list) or `GROQ_MODEL` with `pnpm wrangler secret put`. Default Gemini models:
  gemini-3.5-flash-lite, then gemini-3.5-flash (Google retired gemini-2.5-flash for new keys in Dec 2026).
- Every chat is in /admin (Chatbot section) for 90 days.
