/**
 * "See your app" on the home page (TryIt.astro). Sends the visitor's words to /api/sketch, fills the sample screens in the 3D
 * scene (SampleScreen.astro) and the text result, and carries the idea into the contact form. If the AI can't answer, a
 * ready-made sample is shown and named as one. Everything is written with textContent. The scene and PK Buddy follow
 * the 'pk:build' event (start, done, stop).
 */
import type { Sketch } from '../lib/sketch';
import { sampleFor } from './sketch-samples';
import { loadTurnstileApi, type Turnstile } from './turnstile';

const box = document.querySelector<HTMLElement>('[data-tryit]')!;
const $ = <T extends HTMLElement>(s: string) => box.querySelector<T>(s)!;
const form = $<HTMLFormElement>('form');
const input = $<HTMLInputElement>('input');
const go = $<HTMLButtonElement>('.try-go');
const label = $('[data-try-label]');
const status = $('[data-try-status]');
const result = $('[data-try-result]');
const scene = document.querySelector<HTMLElement>('[data-scene]');
const world = scene?.querySelector<HTMLElement>('[data-world]');
const hero = box.closest('section');
const caption = scene?.querySelector<HTMLElement>('figcaption');
const ownCaption = caption ? [...caption.childNodes] : [];

const tell = (state: 'start' | 'done' | 'stop') => dispatchEvent(new CustomEvent('pk:build', { detail: state }));

/* ---------- Cloudflare's check: ready by the time someone has typed ---------- */

let api: Turnstile | undefined;
let widget: string | undefined;
let token = '';
let started = false;
let waiting: ((t: string) => void) | null = null;
const gotToken = (t: string) => {
  token = t;
  waiting?.(t);
  waiting = null;
};
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
export function prepare() {
  // On a phone the bottom buttons can lie over the field: bring the form to the middle.
  if (document.activeElement === input && matchMedia('(max-width: 40rem)').matches) {
    form.scrollIntoView({ block: 'center', behavior: still() ? 'instant' : 'smooth' });
  }
  const sitekey = box.dataset.siteKey;
  if (started || !sitekey) return;
  started = true;
  loadTurnstileApi()
    .then((ts) => {
      api = ts;
      widget = ts.render($('[data-try-check]'), {
        sitekey,
        appearance: 'interaction-only',
        theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
        callback: gotToken,
        'expired-callback': () => (token = ''),
        'error-callback': () => {
          gotToken('');
          return false;
        },
      });
    })
    .catch(() => {
      started = false;
      gotToken('');
    });
}
const getToken = () =>
  token
    ? Promise.resolve(token)
    : new Promise<string>((resolve) => {
        waiting = resolve;
        setTimeout(() => resolve(token), 15_000);
      });

/* ---------- Showing a sample ---------- */

const money = (s: Sketch, n: number) => s.currency + n.toLocaleString(s.currency === '₹' ? 'en-IN' : 'en');

function fill(s: Sketch) {
  if (!world) return;
  const total = s.panel.rows.reduce((sum, r) => sum + r.qty * r.price, 0);
  const words: Record<string, string> = {
    name: s.name,
    icon: s.items[0].icon,
    title: s.title,
    line: s.line,
    panel: s.panel.title,
    action: s.panel.action,
    total: money(s, total),
  };
  for (let i = 0; i < 5; i++) words[`menu${i}`] = s.menu[i] ?? '';
  s.items.forEach((it, i) =>
    Object.assign(words, {
      [`icon${i}`]: it.icon,
      [`item${i}`]: it.name,
      [`note${i}`]: it.note,
      [`price${i}`]: it.price ? money(s, it.price) : '',
      [`tag${i}`]: it.tag,
    }),
  );
  for (let i = 0; i < 3; i++) {
    const r = s.panel.rows[i];
    words[`row${i}`] = r?.name ?? '';
    words[`qty${i}`] = r ? `${r.qty} × ${money(s, r.price)}` : '';
    words[`sum${i}`] = r ? money(s, r.qty * r.price) : '';
  }
  world.querySelectorAll<HTMLElement>('[data-s]').forEach((el) => (el.textContent = words[el.dataset.s!] ?? ''));
  world.style.setProperty('--hue', String(s.hue));
}

let shown: Sketch | null = null;
let asked = '';

function show(s: Sketch, text: string, kind: 'ai' | 'ready', note = '') {
  shown = s;
  asked = text;
  fill(s);
  if (world) {
    // The scene keeps its height, so nothing below it jumps.
    if (!world.classList.contains('sampled')) world.style.minHeight = `${world.offsetHeight}px`;
    world.classList.remove('sampled');
    void world.offsetWidth;
    world.classList.add('sampled');
  }
  if (caption) caption.textContent = `A sample ${kind === 'ai' ? 'drawn by AI' : 'app'}, not a real product. Names, prices and numbers are invented.`;
  $('[data-try-kind]').textContent = kind === 'ai' ? 'Sample, made by AI' : 'Ready-made sample';
  $('[data-try-name]').textContent = s.name;
  $('[data-try-line]').textContent = s.line;
  $('[data-try-helps]').replaceChildren(
    ...s.helps.map((h) => {
      const li = document.createElement('li');
      li.textContent = h;
      return li;
    }),
  );
  status.textContent = note;
  form.hidden = true;
  hero?.classList.add('has-sample');
  result.hidden = false;
  $('[data-try-name]').focus({ preventScroll: true }); // the form it replaced had the focus
  tell('done');
  // Phones and tablets: the scene is below the text, so bring both into view.
  if (matchMedia('(max-width: 63.99rem)').matches) {
    box.scrollIntoView({ block: 'start', behavior: still() ? 'instant' : 'smooth' });
  }
}

export function example(name: string) {
  if (busy) return;
  input.value = name;
  show(sampleFor(name), name, 'ready');
}

let busy = false;
export async function ask(raw: string) {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (busy) return;
  if (text.length < 3) {
    status.textContent = 'Write a few words about your business, for example "clinic in Pali".';
    input.focus();
    return;
  }
  busy = true;
  go.setAttribute('aria-disabled', 'true');
  label.textContent = 'Building…';
  status.textContent = 'Building a sample for you. It takes a few seconds.';
  tell('start');
  prepare();
  let error = 'busy';
  try {
    const check = await getToken();
    if (check) {
      const res = await fetch('/api/sketch', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text, token: check }),
        signal: AbortSignal.timeout(30_000),
      });
      const data = (await res.json()) as { ok: true; sketch: Sketch } | { ok: false; error: string };
      if (data.ok) {
        show(data.sketch, text, 'ai');
        return;
      }
      error = data.error;
    } else error = 'captcha';
  } catch {
    // Offline, too slow or a broken answer: the ready-made sample below.
  } finally {
    busy = false;
    go.removeAttribute('aria-disabled');
    label.textContent = 'Show me';
    // A check can be used once.
    token = '';
    if (api && widget !== undefined) api.reset(widget);
  }
  if (error === 'unclear' || error === 'invalid') {
    tell('stop');
    status.textContent = 'We couldn’t tell what the business is. Try something like "furniture shop" or "dental clinic".';
    input.focus();
    return;
  }
  show(
    sampleFor(text),
    text,
    'ready',
    error === 'limit'
      ? 'You have made a lot of samples today, so here is a ready-made one close to yours.'
      : 'Our AI is busy right now, so here is a ready-made sample close to yours.',
  );
}

$('[data-try-back]').addEventListener('click', () => {
  shown = null;
  world?.classList.remove('sampled');
  if (world) world.style.minHeight = '';
  caption?.replaceChildren(...ownCaption);
  status.textContent = '';
  result.hidden = true;
  form.hidden = false;
  hero?.classList.remove('has-sample');
  tell('stop');
  input.select();
  input.focus({ preventScroll: true });
});

// "I want this": the idea goes into the contact form, where the visitor can change it before sending anything.
let filled = '';
$('[data-try-want]').addEventListener('click', () => {
  const message = document.querySelector<HTMLTextAreaElement>('#lead-message');
  const service = document.querySelector<HTMLSelectElement>('#lead-service');
  if (!shown || !message) return;
  if (!message.value.trim() || message.value === filled) {
    filled = `My business: ${asked}.\nI saw the sample app "${shown.name}" on your website and would like something like it:\n${shown.helps.map((h) => `- ${h}`).join('\n')}\n`;
    message.value = filled;
  }
  if (service && !service.value && [...service.options].some((o) => o.value === shown!.service)) service.value = shown.service;
});
