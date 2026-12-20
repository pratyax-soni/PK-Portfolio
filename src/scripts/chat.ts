/**
 * Chat window behaviour, loaded on the first click of the chat button (see ChatWidget.astro).
 * The conversation is kept in sessionStorage so it survives moving between pages, and is gone when the tab closes.
 * Messages are always inserted as text; only links to this site and to WhatsApp become clickable.
 */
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

type State = { convo: string; messages: Msg[] };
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
    sessionStorage.setItem(KEY, JSON.stringify({ convo: state.convo, messages: state.messages.slice(-30) }));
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

function bubble(msg: Msg) {
  const p = document.createElement('p');
  p.className = `msg ${msg.role}${msg.error ? ' error' : ''}`;
  if (msg.role === 'user') p.textContent = msg.text;
  else p.append(render(msg.text));
  log.append(p);
  log.scrollTop = log.scrollHeight;
  return p;
}

state.messages.forEach(bubble);

export function toggleChat(force?: boolean, focus = true) {
  const open = force ?? panel.hidden;
  panel.hidden = !open;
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

let busy = false;
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text || busy) return;
  busy = true;
  send.disabled = true;

  const mine: Msg = { role: 'user', text };
  state.messages.push(mine);
  bubble(mine);
  persist();
  input.value = '';
  input.style.height = 'auto';

  const typing = bubble({ role: 'bot', text: 'Typing…' });
  typing.classList.add('typing');
  log.setAttribute('aria-busy', 'true');

  let reply: Msg;
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ convo: state.convo, text }),
      credentials: 'same-origin',
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; reply?: string; error?: string };
    reply = data.ok && data.reply
      ? { role: 'bot', text: data.reply }
      : { role: 'bot', text: data.error ?? 'Something went wrong. Please try again, or message us on WhatsApp.', error: true };
  } catch {
    reply = { role: 'bot', text: "We couldn't reach the assistant. Check your connection and try again.", error: true };
  }

  typing.remove();
  log.removeAttribute('aria-busy');
  bubble(reply);
  if (!reply.error) state.messages.push(reply);
  persist();
  busy = false;
  send.disabled = false;
  input.focus();
});
