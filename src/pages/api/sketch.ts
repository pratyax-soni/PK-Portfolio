/**
 * POST /api/sketch { text, token } → { ok, sketch } | { ok: false, error }. The home page's "see your app" sample.
 * Same protection as the chatbot: same-origin only · a Turnstile check on every request · hourly and daily limits per
 * connection · a daily cap for the site that also counts toward the chatbot's AI cap · nothing written once a limit is
 * hit · Gemini first, Groq as backup. The answer is cleaned by readSketch(); the request is saved like a chat message
 * (no IP, no name, deleted after 90 days by /api/chat). On any error the page shows a ready-made sample instead.
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { z } from 'astro/zod';
import { indiaDay, ipOf, isBot, sameOrigin } from '../../lib/admin';
import { CHAT_LIMITS, askGemini, askGroq } from '../../lib/chat';
import { sha256Hex, verifyTurnstile } from '../../lib/lead';
import { SKETCH_LIMITS, SKETCH_MARK, readSketch, sketchPrompt } from '../../lib/sketch';

export const prerender = false;

const answer = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const bodySchema = z.object({
  text: z.string().trim().min(3).max(SKETCH_LIMITS.maxChars),
  token: z.string().max(2048),
});

export const ALL: APIRoute = () => new Response(null, { status: 405, headers: { allow: 'POST' } });

export const POST: APIRoute = async ({ request, url, clientAddress }) => {
  if (!sameOrigin(request, url) || isBot(request.headers.get('user-agent') ?? '')) return answer({ ok: false, error: 'blocked' }, 403);
  if (Number(request.headers.get('content-length') ?? 0) > 4096) return answer({ ok: false, error: 'invalid' }, 413);
  let parsed;
  try {
    parsed = bodySchema.safeParse(JSON.parse((await request.text()).slice(0, 4096)));
  } catch {
    parsed = null;
  }
  if (!parsed?.success) return answer({ ok: false, error: 'invalid' }, 400);
  const { text, token } = parsed.data;

  const day = indiaDay();
  const ip = ipOf(request, clientAddress);
  const visitor = (await sha256Hex(`${env.IP_HASH_SALT ?? ''}:${day}:${ip}`)).slice(0, 32);
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();

  try {
    const mark = `${SKETCH_MARK}%`;
    const [mine, today] = await Promise.all([
      env.DB.prepare(
        "SELECT COUNT(*) AS day, COALESCE(SUM(ts > ?), 0) AS hour FROM chat_messages WHERE visitor = ? AND day = ? AND role = 'user' AND text LIKE ?",
      )
        .bind(hourAgo, visitor, day, mark)
        .first<{ day: number; hour: number }>(),
      env.DB.prepare(
        "SELECT COUNT(*) AS n, COALESCE(SUM(text LIKE ?), 0) AS sketches FROM chat_messages WHERE day = ? AND role = 'user'",
      )
        .bind(mark, day)
        .first<{ n: number; sketches: number }>(),
    ]);
    if ((mine?.hour ?? 0) >= SKETCH_LIMITS.perHour || (mine?.day ?? 0) >= SKETCH_LIMITS.perConnectionDay) {
      return answer({ ok: false, error: 'limit' }, 429);
    }
    if ((today?.sketches ?? 0) >= SKETCH_LIMITS.perDay || (today?.n ?? 0) >= CHAT_LIMITS.perDay) {
      return answer({ ok: false, error: 'busy' }, 503);
    }
    if (!(await verifyTurnstile(token, env.TURNSTILE_SECRET, ip))) return answer({ ok: false, error: 'captcha' }, 403);

    const convo = crypto.randomUUID();
    const save = (role: 'user' | 'bot', body: string, provider: string | null = null) =>
      env.DB.prepare('INSERT INTO chat_messages (day, convo, visitor, role, text, provider) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(day, convo, visitor, role, body, provider)
        .run();
    await save('user', SKETCH_MARK + text);

    const turns = [{ role: 'user' as const, text: `<business>${text.replace(/[<>]/g, ' ')}</business>` }];
    const opts = { maxTokens: SKETCH_LIMITS.maxTokens, json: true };
    const errors: string[] = [];
    for (const [provider, ask] of [
      ['gemini', () => env.GEMINI_API_KEY && askGemini(env.GEMINI_API_KEY, env.GEMINI_MODEL, sketchPrompt, turns, opts)],
      ['groq', () => env.GROQ_API_KEY && askGroq(env.GROQ_API_KEY, env.GROQ_MODEL, sketchPrompt, turns, opts)],
    ] as const) {
      const r = await ask();
      if (!r) continue;
      const sketch = r.ok ? readSketch(r.text) : null;
      if (sketch === 'refused') {
        await save('bot', 'Not a business: no sample made.', provider);
        return answer({ ok: false, error: 'unclear' }, 422);
      }
      if (sketch) {
        await save('bot', `Showed a sample app: ${sketch.name}. ${sketch.line} Helps with: ${sketch.helps.join('; ')}.`, provider);
        return answer({ ok: true, sketch });
      }
      errors.push(r.ok ? `${provider}: answer in the wrong shape` : r.error);
    }
    if (errors.length) console.error('[sketch] no usable answer:', errors);
    await save('bot', 'The AI was not available: showed a ready-made sample.', 'error');
    return answer({ ok: false, error: 'busy' }, 503);
  } catch (err) {
    console.error('[sketch] failed', err);
    return answer({ ok: false, error: 'busy' }, 500);
  }
};
