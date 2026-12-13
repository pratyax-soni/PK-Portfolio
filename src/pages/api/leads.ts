/**
 * POST /api/leads: contact form → validation → Turnstile → rate limit → D1 → two Brevo emails
 * (+ an optional WhatsApp alert to the founders). The lead is saved before any message is attempted;
 * failures are logged and stored on the row (email_error).
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getCollection } from 'astro:content';
import {
  RATE_LIMIT,
  ackEmail,
  founderEmail,
  leadSchema,
  sendBrevoEmail,
  sendWhatsAppAlert,
  sha256Hex,
  verifyTurnstile,
  type LeadResponse,
} from '../../lib/lead';

export const prerender = false;

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  // Never cached anywhere: each answer is about one visitor's submission.
  'cache-control': 'no-store',
};
const json = (body: LeadResponse, status: number, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });

/** A real enquiry is a few KB at most; anything larger is refused before it is read. */
const MAX_BODY_BYTES = 16 * 1024;
const badRequest = () => json({ ok: false, error: 'bad_request', message: 'The form could not be read. Please try again.' }, 400);

/** Any other method on this URL: 405, and say which one is allowed. */
export const ALL: APIRoute = () =>
  json({ ok: false, error: 'bad_request', message: 'Method not allowed.' }, 405, { allow: 'POST' });

export const POST: APIRoute = async ({ request, clientAddress, locals, url }) => {
  // 1. Only our own pages may post here. Browsers always send Origin on a POST from a page; a request from
  // another site's page is refused. (No CORS headers are ever sent, so other sites can't read answers either.)
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) {
    return json({ ok: false, error: 'bad_request', message: 'This form can only be sent from our website.' }, 403);
  }
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return json({ ok: false, error: 'bad_request', message: 'The form could not be read. Please try again.' }, 415);
  }
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY_BYTES) {
    return json({ ok: false, error: 'bad_request', message: 'The message is too long. Please shorten it.' }, 413);
  }

  // 2. Read at most MAX_BODY_BYTES (content-length can be missing or wrong), then parse.
  let raw: unknown;
  try {
    const text = await readLimited(request, MAX_BODY_BYTES);
    if (text === null) {
      return json({ ok: false, error: 'bad_request', message: 'The message is too long. Please shorten it.' }, 413);
    }
    raw = JSON.parse(text);
  } catch {
    return badRequest();
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return badRequest();

  // 2. Validate (server is the source of truth)
  const parsed = leadSchema.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? 'form');
      // Our own messages are written for people; the validator's built-in ones (missing or wrong type)
      // describe internals, so they get a plain sentence instead.
      fields[key] ??= issue.code === 'invalid_type' ? 'Please fill this in.' : issue.message;
    }
    return json({ ok: false, error: 'validation', fields }, 400);
  }
  const lead = parsed.data;

  // Honeypot filled: pretend success, store nothing (only a count for the dashboard).
  if (lead.website) {
    await recordBlocked('honeypot');
    return json({ ok: true }, 200);
  }

  const services = await getCollection('services');
  const serviceLabel =
    lead.service === 'not-sure' ? 'Not sure yet' : services.find((s) => s.id === lead.service)?.data.title;
  if (!serviceLabel) {
    return json({ ok: false, error: 'validation', fields: { service: 'Please choose what you need help with.' } }, 400);
  }

  const ip = request.headers.get('cf-connecting-ip') ?? clientAddress ?? '';

  // 3. Turnstile
  if (!(await verifyTurnstile(lead.turnstileToken, env.TURNSTILE_SECRET, ip))) {
    await recordBlocked('captcha');
    return json(
      { ok: false, error: 'captcha', message: 'We could not verify that a person sent this. Please wait a moment and send it again, or message us on WhatsApp.' },
      400,
    );
  }

  try {
    const ipHash = await sha256Hex(`${env.IP_HASH_SALT ?? ''}:${ip}`);

    // 4. Rate limit per hashed IP
    const since = new Date(Date.now() - RATE_LIMIT.windowMinutes * 60_000).toISOString();
    const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM leads WHERE ip_hash = ? AND created_at > ?')
      .bind(ipHash, since)
      .first<{ n: number }>();
    if ((recent?.n ?? 0) >= RATE_LIMIT.max) {
      await recordBlocked('rate_limit');
      return json(
        { ok: false, error: 'rate_limited', message: 'Too many messages from this connection. Please try again in an hour, or email us.' },
        429,
      );
    }

    // 5. Insert (duplicate submission IDs are ignored, so retries never create a second lead)
    const row = await env.DB.prepare(
      `INSERT INTO leads (submission_id, name, email, phone, company, service, message, ip_hash, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(submission_id) DO NOTHING
       RETURNING id`,
    )
      .bind(
        lead.submissionId,
        lead.name,
        lead.email,
        lead.phone || null,
        lead.company || null,
        lead.service,
        lead.message,
        ipHash,
        request.headers.get('user-agent')?.slice(0, 300) ?? null,
      )
      .first<{ id: number }>();

    if (!row) return json({ ok: true }, 200); // duplicate: already saved and emailed

    // 6. Emails, after the response where the runtime allows it
    const work = sendLeadEmails(row.id, lead, serviceLabel).catch((err) => console.error('[leads] email step failed', err));
    const ctx = (locals as { cfContext?: { waitUntil(p: Promise<unknown>): void } }).cfContext;
    if (ctx?.waitUntil) ctx.waitUntil(work);
    else await work;

    return json({ ok: true }, 200);
  } catch (err) {
    console.error('[leads] database error', err);
    return json(
      { ok: false, error: 'server', message: 'Something went wrong on our side. Please try again, or contact us another way.' },
      500,
    );
  }
};

async function sendLeadEmails(id: number, lead: Parameters<typeof ackEmail>[0], serviceLabel: string) {
  const cfg = { apiKey: env.BREVO_API_KEY, sender: env.BREVO_SENDER_EMAIL };
  const errors: string[] = [];

  if (env.LEAD_NOTIFY_EMAIL) {
    const res = await sendBrevoEmail(cfg, {
      to: { email: env.LEAD_NOTIFY_EMAIL },
      replyTo: { email: lead.email, name: lead.name },
      ...founderEmail(lead, serviceLabel, id),
    });
    if (res.ok) await env.DB.prepare(`UPDATE leads SET notified_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`).bind(id).run();
    else errors.push(`notify: ${res.error}`);
  } else {
    errors.push('notify: LEAD_NOTIFY_EMAIL not set');
  }

  const ack = await sendBrevoEmail(cfg, { to: { email: lead.email, name: lead.name }, ...ackEmail(lead) });
  if (ack.ok) await env.DB.prepare(`UPDATE leads SET ack_sent_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`).bind(id).run();
  else errors.push(`ack: ${ack.error}`);

  const wa = await sendWhatsAppAlert(
    { token: env.WHATSAPP_TOKEN, phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID, to: env.WHATSAPP_NOTIFY_TO, template: env.WHATSAPP_TEMPLATE },
    lead,
    serviceLabel,
  );
  if (wa && !wa.ok) errors.push(`whatsapp: ${wa.error}`);

  if (errors.length) {
    console.error(`[leads] lead #${id} saved, message problems:`, errors);
    await env.DB.prepare('UPDATE leads SET email_error = ? WHERE id = ?').bind(errors.join(' | ').slice(0, 2000), id).run();
  }
}

/** Counts an enquiry that was stopped (shown on the owner dashboard). Never fails the request. */
async function recordBlocked(reason: 'captcha' | 'rate_limit' | 'honeypot') {
  try {
    await env.DB.prepare('INSERT INTO blocked (reason) VALUES (?)').bind(reason).run();
  } catch (err) {
    console.error('[leads] could not record a blocked enquiry', err);
  }
}

/** Reads the body as text, giving up (null) once it passes `limit` bytes. */
async function readLimited(request: Request, limit: number): Promise<string | null> {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(all);
}
