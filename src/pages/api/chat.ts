/**
 * POST /api/chat { convo, text } → { ok, reply }. The website chatbot.
 * Same-origin only · per-visitor hourly limit · site-wide daily cap (free quotas) · history comes from D1, never
 * from the browser · Gemini first, Groq as backup · every message saved (no IP, no name), kept 90 days.
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { z } from 'astro/zod';
import { indiaDay, ipOf, isBot, sameOrigin } from '../../lib/admin';
import { CHAT_LIMITS, askGemini, askGroq, cleanReply, systemPrompt, type ChatTurn } from '../../lib/chat';
import { sha256Hex } from '../../lib/lead';
import { whatsappUrl } from '../../config/site';

export const prerender = false;

const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const answer = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });

const bodySchema = z.object({
  convo: z.uuid(),
  text: z.string().trim().min(1).max(CHAT_LIMITS.maxChars),
});

const BUSY = `The assistant is busy right now. You can message us on WhatsApp (${whatsappUrl('Hi PK Solutions, I have a question')}) or use the contact form, and a person will reply.`;
const OFFLINE = `The assistant isn't available right now. Please message us on WhatsApp (${whatsappUrl('Hi PK Solutions, I have a question')}) or use the contact form, and a person will reply.`;

export const ALL: APIRoute = () => new Response(null, { status: 405, headers: { allow: 'POST' } });

export const POST: APIRoute = async ({ request, url, site, clientAddress, locals }) => {
  if (!sameOrigin(request, url)) return answer({ ok: false, error: 'This chat only works on our website.' }, 403);
  const ua = request.headers.get('user-agent') ?? '';
  if (isBot(ua)) return answer({ ok: false, error: 'Not available.' }, 403);
  if (Number(request.headers.get('content-length') ?? 0) > 4096) return answer({ ok: false, error: 'That message is too long.' }, 413);

  let parsed;
  try {
    parsed = bodySchema.safeParse(JSON.parse((await request.text()).slice(0, 4096)));
  } catch {
    parsed = null;
  }
  if (!parsed?.success) {
    return answer({ ok: false, error: `Please write a message of up to ${CHAT_LIMITS.maxChars} characters.` }, 400);
  }
  const { convo, text } = parsed.data;

  const day = indiaDay();
  const visitor = (await sha256Hex(`${env.IP_HASH_SALT ?? ''}:${day}:${ipOf(request, clientAddress)}:${ua}`)).slice(0, 32);
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();

  try {
    const [mine, today, history] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) AS n FROM chat_messages WHERE visitor = ? AND role = 'user' AND ts > ?")
        .bind(visitor, hourAgo)
        .first<{ n: number }>(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM chat_messages WHERE day = ? AND role = 'user'").bind(day).first<{ n: number }>(),
      env.DB.prepare('SELECT role, text FROM chat_messages WHERE convo = ? ORDER BY id DESC LIMIT ?')
        .bind(convo, CHAT_LIMITS.history)
        .all<ChatTurn>(),
    ]);
    if ((mine?.n ?? 0) >= CHAT_LIMITS.perHour) {
      return answer({ ok: false, error: 'You have sent a lot of messages this hour. Please try again later, or message us on WhatsApp.' }, 429);
    }

    const save = (role: 'user' | 'bot', body: string, provider: string | null = null) =>
      env.DB.prepare('INSERT INTO chat_messages (day, convo, visitor, role, text, provider) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(day, convo, visitor, role, body, provider)
        .run();

    await save('user', text);

    // Over the daily cap, or no keys set: a polite hand-over to people instead of an AI answer.
    if ((today?.n ?? 0) >= CHAT_LIMITS.perDay || (!env.GEMINI_API_KEY && !env.GROQ_API_KEY)) {
      const reply = (today?.n ?? 0) >= CHAT_LIMITS.perDay ? BUSY : OFFLINE;
      await save('bot', reply, 'limit');
      return answer({ ok: true, reply });
    }

    const turns: ChatTurn[] = [...(history.results ?? [])].reverse().concat({ role: 'user', text });
    // Providers expect the conversation to start with the visitor.
    while (turns.length && turns[0].role !== 'user') turns.shift();
    const system = await systemPrompt((site ?? url).href);

    const errors: string[] = [];
    let reply = '';
    let provider = '';
    if (env.GEMINI_API_KEY) {
      const r = await askGemini(env.GEMINI_API_KEY, env.GEMINI_MODEL, system, turns);
      if (r.ok) [reply, provider] = [r.text, 'gemini'];
      else errors.push(r.error);
    }
    if (!reply && env.GROQ_API_KEY) {
      const r = await askGroq(env.GROQ_API_KEY, env.GROQ_MODEL, system, turns);
      if (r.ok) [reply, provider] = [r.text, 'groq'];
      else errors.push(r.error);
    }
    if (!reply) {
      console.error('[chat] both providers failed:', errors);
      await save('bot', BUSY, 'error');
      return answer({ ok: true, reply: BUSY });
    }

    reply = cleanReply(reply);
    await save('bot', reply, provider);

    // Now and then, delete messages older than 90 days (after the answer is sent).
    if (Math.random() < 0.02) {
      const cleanup = env.DB.prepare('DELETE FROM chat_messages WHERE ts < ?')
        .bind(new Date(Date.now() - 90 * 86_400_000).toISOString())
        .run()
        .catch((err) => console.error('[chat] cleanup failed', err));
      (locals as { cfContext?: { waitUntil(p: Promise<unknown>): void } }).cfContext?.waitUntil(cleanup);
    }

    return answer({ ok: true, reply });
  } catch (err) {
    console.error('[chat] failed', err);
    return answer({ ok: false, error: 'Something went wrong. Please try again, or message us on WhatsApp.' }, 500);
  }
};
