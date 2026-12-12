/**
 * Lead pipeline helpers, used only by src/pages/api/leads.ts (server side).
 * Every external call is wrapped so one failure never loses a lead.
 */
import { z } from 'astro/zod';

/** Single-line fields: no control characters (line breaks, tabs, NUL), so they can't break an email header or log line. */
const NO_CONTROL = /^[^\u0000-\u001f\u007f]*$/;
const oneLine = 'Please keep this on one line.';

export const leadSchema = z.object({
  submissionId: z.uuid({ message: 'Please reload the page and try again.' }),
  name: z.string().trim().min(2, 'Please tell us your name.').max(100, 'Please shorten your name.').regex(NO_CONTROL, oneLine),
  email: z.string().trim().toLowerCase().pipe(z.email('Please enter a valid email address.').max(200)),
  phone: z
    .string()
    .trim()
    .max(30, 'Please shorten the phone number.')
    .regex(/^[+\d\s().-]*$/, 'Use digits, spaces and + only.')
    .optional()
    .default(''),
  company: z.string().trim().max(120, 'Please shorten the company name.').regex(NO_CONTROL, oneLine).optional().default(''),
  service: z
    .string()
    .trim()
    .min(1, 'Please choose what you need help with.')
    .max(40)
    .regex(/^[a-z0-9-]+$/, 'Please choose what you need help with.'),
  message: z
    .string()
    .trim()
    .min(10, 'Please tell us a little more (at least 10 characters).')
    .max(5000, 'Please keep the message under 5,000 characters.'),
  turnstileToken: z.string().max(4096).optional().default(''),
  /** Honeypot: hidden from people, so only bots fill it in. */
  website: z.string().max(500).optional().default(''),
});

export type Lead = z.infer<typeof leadSchema>;

export type LeadResponse =
  | { ok: true }
  | { ok: false; error: 'validation'; fields: Record<string, string> }
  | { ok: false; error: 'captcha' | 'rate_limited' | 'server' | 'bad_request'; message: string };

export const RATE_LIMIT = { max: 5, windowMinutes: 60 };

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Server-side Turnstile check. Returns false on any failure (fail closed). */
export async function verifyTurnstile(token: string, secret: string | undefined, ip: string): Promise<boolean> {
  if (!secret || !token) return false;
  try {
    const body = new FormData();
    body.append('secret', secret);
    body.append('response', token);
    if (ip) body.append('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (!data.success) console.warn('[leads] turnstile rejected', data['error-codes']);
    return data.success === true;
  } catch (err) {
    console.error('[leads] turnstile verify failed', err);
    return false;
  }
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

type BrevoConfig = { apiKey?: string; sender?: string };
type SendResult = { ok: true } | { ok: false; error: string };

/** One Brevo transactional email. Logs the raw response body on failure (Brevo errors can mislead). */
export async function sendBrevoEmail(
  cfg: BrevoConfig,
  msg: { to: { email: string; name?: string }; replyTo?: { email: string; name?: string }; subject: string; text: string; html: string },
): Promise<SendResult> {
  if (!cfg.apiKey || !cfg.sender) return { ok: false, error: 'Brevo not configured (BREVO_API_KEY / BREVO_SENDER_EMAIL)' };
  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': cfg.apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'PK Solutions', email: cfg.sender },
        to: [msg.to],
        replyTo: msg.replyTo,
        subject: msg.subject,
        textContent: msg.text,
        htmlContent: msg.html,
      }),
    });
    if (res.ok) return { ok: true };
    const body = await res.text();
    console.error(`[leads] brevo ${res.status}: ${body}`);
    return { ok: false, error: `Brevo ${res.status}: ${body.slice(0, 500)}` };
  } catch (err) {
    console.error('[leads] brevo request failed', err);
    return { ok: false, error: `Brevo request failed: ${String(err).slice(0, 300)}` };
  }
}

export interface WhatsAppConfig {
  token?: string;
  phoneNumberId?: string;
  to?: string;
  template?: string;
}

/** Meta Graph API version for the WhatsApp Cloud API. Check developers.facebook.com/docs/graph-api/changelog yearly. */
const GRAPH_VERSION = 'v26.0';

/**
 * Optional WhatsApp alert to the founders for a new lead (WhatsApp Cloud API, Meta).
 * Off unless WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_NOTIFY_TO are all set.
 * A message we start must use a template approved in WhatsApp Manager; ours takes three body
 * values in this order: name, service, email. Setup: docs/lead-ops.md.
 */
export async function sendWhatsAppAlert(cfg: WhatsAppConfig, lead: Lead, serviceLabel: string): Promise<SendResult | null> {
  if (!cfg.token || !cfg.phoneNumberId || !cfg.to) return null; // not configured: skip quietly
  const clip = (v: string) => v.replace(/\s+/g, ' ').trim().slice(0, 120) || '-';
  try {
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(cfg.phoneNumberId)}/messages`, {
      method: 'POST',
      headers: { authorization: `Bearer ${cfg.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: cfg.to.replace(/\D/g, ''),
        type: 'template',
        template: {
          name: cfg.template || 'new_lead',
          language: { code: 'en' },
          components: [
            {
              type: 'body',
              parameters: [clip(lead.name), clip(serviceLabel), clip(lead.email)].map((text) => ({ type: 'text', text })),
            },
          ],
        },
      }),
    });
    if (res.ok) return { ok: true };
    const body = await res.text();
    console.error(`[leads] whatsapp ${res.status}: ${body}`);
    return { ok: false, error: `WhatsApp ${res.status}: ${body.slice(0, 500)}` };
  } catch (err) {
    console.error('[leads] whatsapp request failed', err);
    return { ok: false, error: `WhatsApp request failed: ${String(err).slice(0, 300)}` };
  }
}

/** The email the founders receive. Reply-To is the lead, so "Reply" answers them directly. */
export function founderEmail(lead: Lead, serviceLabel: string, id: number) {
  const rows: [string, string][] = [
    ['Name', lead.name],
    ['Email', lead.email],
    ['Phone', lead.phone || '—'],
    ['Company', lead.company || '—'],
    ['Needs help with', serviceLabel],
  ];
  const text =
    rows.map(([k, v]) => `${k}: ${v}`).join('\n') + `\n\nMessage:\n${lead.message}\n\nLead #${id}. Reply to this email to answer them.`;
  const html =
    `<table cellpadding="6" style="font-family:system-ui,sans-serif;font-size:15px;border-collapse:collapse">` +
    rows.map(([k, v]) => `<tr><td style="color:#6b6b66">${k}</td><td>${escapeHtml(v)}</td></tr>`).join('') +
    `</table><p style="font-family:system-ui,sans-serif;font-size:15px;white-space:pre-wrap;border-left:3px solid #c2410c;padding-left:12px">${escapeHtml(lead.message)}</p>` +
    `<p style="font-family:system-ui,sans-serif;font-size:13px;color:#6b6b66">Lead #${id}. Reply to this email to answer them.</p>`;
  return { subject: `New enquiry: ${lead.name} (${serviceLabel})`, text, html };
}

/**
 * The automatic acknowledgement the person receives. It deliberately does not repeat their message: the
 * address is whatever was typed into the form, so echoing text back would let anyone use our verified sender
 * to deliver their own words to a stranger's inbox.
 */
export function ackEmail(lead: Lead) {
  const first = lead.name.split(/\s+/)[0];
  const text =
    `Hi ${first},\n\nThanks for getting in touch with PK Solutions. We read every message ourselves, and one of us will reply to you by email shortly.\n\n` +
    `If you didn't send a message through our website, you can ignore this email.\n\nPK Solutions`;
  const html =
    `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6;color:#141413;max-width:560px">` +
    `<p>Hi ${escapeHtml(first)},</p><p>Thanks for getting in touch with PK Solutions. We read every message ourselves, and one of us will reply to you by email shortly.</p>` +
    `<p style="color:#6b6b66">If you didn't send a message through our website, you can ignore this email.</p>` +
    `<p>PK Solutions</p></div>`;
  return { subject: 'Thanks, we have your message', text, html };
}
