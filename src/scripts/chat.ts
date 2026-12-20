/**
 * Chat window behaviour, loaded on the first click of the chat button (see ChatWidget.astro).
 * The conversation is kept in sessionStorage so it survives moving between pages, and is gone when the tab closes.
 * Messages are always inserted as text; only links to this site and to WhatsApp become clickable.
 * The first message of a conversation carries a Turnstile token (the server refuses a new conversation without one).
 */
import { loadTurnstileApi, type Turnstile } from './turnstile';

type Msg = { role: 'user' | 'bot'; text: string; error?: boolean };

const KEY = 'pk-chat';
const OPEN_KEY = 'pk-chat-open';

const root = document.querySelector<HTMLElement>('[data-chat]')!;
const panel = root.querySelector<HTMLElement>('#chat-panel')!;
const toggle = root.querySelector<HTMLButtonElement>('[data-chat-toggle]')!;
const closeBtn = root.querySelector<HTMLButtonElement>('[data-chat-close]')!;
const log = root.querySelector<HTMLElement>('[data-chat-log]')!;
const form = root.querySelector<HTMLFormElement>('[data-chat-form]')!;
const input = root.querySelector<HTMLTextAreaElement>('[data-chat-input]')!;
const send = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
const tsBox = root.querySelector<HTMLElement>('[data-chat-turnstile]')!;
const siteKey = root.dataset.siteKey ?? '';

/** verified: the server has accepted this conversation, so no more Turnstile checks are needed. */
type State = { convo: string; messages: Msg[]; verified?: boolean; suggest?: string[] };
const load = (): State => {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as State | null;
    if (s?.convo && Array.isArray(s.messages)) return s;
  } catch {}
  return { convo: crypto.randomUUID(), messages: [] };
};
const state = load();
const persist = () => {
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({ convo: state.convo, messages: state.messages.slice(-30), verified: state.verified, suggest: state.suggest }),
    );
  } catch {}
};

const SAFE_HOSTS = new Set([location.host, 'wa.me', 'api.whatsapp.com']);
const URL_RE = /https?:\/\/[^\s<>()"']+[^\s<>()"'.,;:!?]/g;

/** Text with links to our own site and WhatsApp made clickable; everything else stays plain text. */
function render(text: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    let url: URL | null = null;
    try {
      url = new URL(m[0]);
    } catch {}
    if (!url || !SAFE_HOSTS.has(url.host)) continue;
    frag.append(text.slice(last, m.index));
    const a = document.createElement('a');
    const own = url.host === location.host;
    a.href = url.href;
    a.textContent = own ? url.pathname.replace(/\.html$/, '') || '/' : 'WhatsApp';
    if (!own) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    frag.append(a);
    last = (m.index ?? 0) + m[0].length;
  }
  frag.append(text.slice(last));
  return frag;
}

let ready = false;

function bubble(msg: Msg) {
  const p = document.createElement('p');
  p.className = `msg ${msg.role}${msg.error ? ' error' : ''}`;
  if (msg.role === 'user') p.textContent = msg.text;
  else p.append(render(msg.text));
  if (ready) p.classList.add('fresh');
  log.append(p);
  log.scrollTop = log.scrollHeight;
  return p;
}

/** Questions offered before the first message. */
const STARTERS = [
  'What do you build?',
  'How much does a WhatsApp bot cost?',
  'Can you upgrade my old .NET or PHP app?',
  'Mujhe business ke liye software chahiye',
];

/** Tappable follow-up questions under the latest answer. Inserted as text; tapping one sends it. */
function showChips(list: string[] = []) {
  log.querySelector('.chips')?.remove();
  if (!list.length) return;
  const box = document.createElement('div');
  box.className = 'chips';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Suggested questions');
  for (const q of list) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = q;
    b.addEventListener('click', () => {
      if (busy) return;
      input.value = q;
      form.requestSubmit();
    });
    box.append(b);
  }
  if (ready) box.classList.add('fresh');
  log.append(box);
  log.scrollTop = log.scrollHeight;
}

state.messages.forEach(bubble);
showChips(state.messages.length ? state.suggest : STARTERS);
ready = true; // from here on, new messages and chips animate in

/** The window plays a short closing animation before it is hidden, unless motion is off. */
const calm = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
let closing = 0;

export function toggleChat(force?: boolean, focus = true) {
  const open = force ?? (panel.hidden || panel.classList.contains('closing'));
  clearTimeout(closing);
  panel.classList.remove('closing');
  if (open || calm() || panel.hidden) panel.hidden = !open;
  else {
    panel.classList.add('closing');
    closing = window.setTimeout(() => {
      panel.hidden = true;
      panel.classList.remove('closing');
    }, 220);
  }
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Close chat' : 'Ask us');
  try {
    sessionStorage.setItem(OPEN_KEY, open ? '1' : '0');
  } catch {}
  if (open) {
    log.scrollTop = log.scrollHeight;
    if (focus) input.focus();
  } else if (focus) {
    toggle.focus();
  }
}

closeBtn.addEventListener('click', () => toggleChat(false));
// Escape closes the window when focus is in the chat or nowhere in particular (not while using the page itself).
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || panel.hidden) return;
  const at = document.activeElement;
  if (!at || at === document.body || root.contains(at)) toggleChat(false);
});

// Grow the box with the text (up to its max height); Enter sends, Shift+Enter makes a new line.
input.addEventListener('input', () => {
  input.style.height = 'auto';
  input.style.height = `${input.scrollHeight}px`;
});
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    form.requestSubmit();
  }
});

// ── Turnstile: prepared as soon as the chat opens, so the token is usually ready by the time someone types. ──
let tsApi: Turnstile | undefined;
let widgetId: string | undefined;
let token = '';
let waiters: ((t: string) => void)[] = [];
const gotToken = (t: string) => {
  token = t;
  waiters.forEach((fn) => fn(t));
  waiters = [];
};
const prepareCheck = () => {
  if (state.verified || !siteKey || widgetId !== undefined) return;
  loadTurnstileApi()
    .then((ts) => {
      tsApi = ts;
      widgetId ??= ts.render(tsBox, {
        sitekey: siteKey,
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
    .catch(() => gotToken(''));
};
const waitForToken = (ms: number) =>
  token
    ? Promise.resolve(token)
    : new Promise<string>((resolve) => {
        waiters.push(resolve);
        setTimeout(() => resolve(token), ms);
      });
const finishCheck = () => {
  state.verified = true;
  if (widgetId !== undefined) tsApi?.remove(widgetId);
  widgetId = undefined;
};
prepareCheck();

let busy = false;
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text || busy) return;
  busy = true;
  send.disabled = true;
  showChips();
  state.suggest = undefined;

  const mine: Msg = { role: 'user', text };
  state.messages.push(mine);
  bubble(mine);
  persist();
  input.value = '';
  input.style.height = 'auto';

  const typing = bubble({ role: 'bot', text: '' });
  typing.classList.add('typing');
  typing.innerHTML =
    '<span class="sr-only">Typing…</span><span class="tdots" aria-hidden="true"><span class="tdot"></span><span class="tdot"></span><span class="tdot"></span></span>';
  log.setAttribute('aria-busy', 'true');

  let reply: Msg;
  try {
    let check = '';
    if (!state.verified && siteKey) {
      prepareCheck();
      check = await waitForToken(15_000);
    }
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ convo: state.convo, text, token: check || undefined }),
      credentials: 'same-origin',
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; reply?: string; error?: string; suggestions?: unknown };
    if (data.ok && data.reply) {
      finishCheck();
      reply = { role: 'bot', text: data.reply };
      state.suggest = Array.isArray(data.suggestions)
        ? data.suggestions.filter((s): s is string => typeof s === 'string').slice(0, 3)
        : undefined;
    } else if (data.error === 'captcha') {
      // Tokens are single use: get a fresh one for the next try.
      token = '';
      if (widgetId !== undefined) tsApi?.reset(widgetId);
      reply = {
        role: 'bot',
        text: "We couldn't confirm you're a person. If a check box appears above, tick it and send again, or message us on WhatsApp.",
        error: true,
      };
    } else {
      reply = { role: 'bot', text: data.error ?? 'Something went wrong. Please try again, or message us on WhatsApp.', error: true };
    }
  } catch {
    reply = { role: 'bot', text: "We couldn't reach the assistant. Check your connection and try again.", error: true };
  }

  typing.remove();
  log.removeAttribute('aria-busy');
  bubble(reply);
  if (!reply.error) state.messages.push(reply);
  showChips(state.suggest);
  persist();
  busy = false;
  send.disabled = false;
  input.focus();
});
