/**
 * PK Buddy and the Ask us button's own moves (founder-requested, Dec 2026). Loaded after page load, when the browser
 * is idle (ChatWidget.astro). Plain script and CSS: no React (it would cost ~68 KB on every page) and no Rive (a new
 * dependency and a separate animation file).
 *
 * PK Buddy is the mascot drawn in public/pk-buddy.svg, fetched here. He peeks in from the right edge above the Ask us
 * button and moves between these states (data-state on .pkb; the CSS does the motion):
 *   away         off screen, before he arrives;
 *   peek         sliding in;
 *   greeting     waves and says "Hey! Need a hand?" (once per visit, then now and then);
 *   wave         waves;
 *   idle         floats gently and blinks;
 *   interacting  the mouse is on him: leans in, eyebrows up, speech bubble shows;
 *   chat-open    the chat window is open: he stands beside it (or peeks over its top on narrow screens).
 * While the page scrolls he tucks further out so he never sits on top of what you are reading. Clicking him or his
 * bubble opens the chat (the Ask us button's own click, so the chat code is untouched). He is decorative for screen
 * readers; the Ask us button is the keyboard and screen-reader way in.
 *
 * If the drawing can't load, the earlier small face peeks in from the top or right edge instead. Every 14–26 s (at
 * most 10 times a page) one thing happens: a wave or greeting, or the button hops, wiggles, looks around or spins.
 * Only while the tab is visible and the chat is closed. With reduced motion or the Motion switch off he is still
 * there, but nothing moves; the fallback face and the button moves don't run at all.
 */
const toggle = document.querySelector<HTMLButtonElement>('[data-chat-toggle]');
const root = document.querySelector<HTMLElement>('[data-chat]');
const panel = document.getElementById('chat-panel');
const buddy = document.querySelector<HTMLElement>('[data-buddy]');
const buddySay = buddy?.querySelector<HTMLElement>('[data-buddy-say]');
const pkb = document.querySelector<HTMLElement>('[data-pkb]');
const pkbSay = pkb?.querySelector<HTMLElement>('[data-pkb-say]');
const fig = pkb?.querySelector<HTMLElement>('[data-pkb-fig]');

const calm = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
const narrow = () => innerWidth < 640;
const isOpen = () => toggle?.getAttribute('aria-expanded') === 'true';
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const GREETING = 'Hey! Need a hand?';
const LINES = [GREETING, 'Ask me anything', 'Questions about price?', 'Stuck? Ask me', 'Hi there!'];
const MOVES = ['hop', 'wiggle', 'look', 'spin'] as const;
type Move = (typeof MOVES)[number];
type State = 'away' | 'peek' | 'greeting' | 'wave' | 'idle' | 'interacting' | 'chat-open';

let mascot = false;
let count = 0;

/* ---------- PK Buddy ---------- */

const getState = () => (pkb?.dataset.state ?? 'away') as State;
const setState = (s: State) => {
  if (pkb) pkb.dataset.state = s;
};
const atHome = () => ['idle', 'greeting', 'wave', 'interacting', 'peek'].includes(getState());

async function mount(): Promise<boolean> {
  if (!pkb || !fig || !toggle) return false;
  try {
    const res = await fetch('/pk-buddy.svg');
    if (!res.ok) return false;
    const text = await res.text();
    if (!text.trimStart().startsWith('<svg')) return false;
    fig.innerHTML = text;
    pkb.classList.add('ready');
    root?.classList.add('has-pkb');
    return true;
  } catch {
    return false;
  }
}

// A move of his own; it ends in idle unless something else (the chat opening, the mouse) took over meanwhile.
async function play(s: 'greeting' | 'wave', ms: number) {
  if (isOpen() || getState() === 'interacting') return;
  setState(s);
  await wait(ms);
  if (getState() === s) setState('idle');
}

function greet(line = GREETING) {
  if (pkbSay) pkbSay.textContent = line;
  return play('greeting', calm() ? 6000 : 4200);
}

// Beside the chat window: to its left when there is room, otherwise peeking over its top edge (the window sits in
// front of him, so his lower half is hidden), otherwise out of the way. offset* ignore transforms, so the window's opening animation and his own
// position don't skew the numbers.
function place() {
  if (!pkb || !panel || panel.hidden) return;
  const w = pkb.offsetWidth;
  const h = pkb.offsetHeight;
  const homeRight = pkb.offsetLeft + w;
  const homeBottom = pkb.offsetTop + h;
  let x: number;
  let y: number;
  if (panel.offsetLeft >= w + 16) {
    x = panel.offsetLeft + w * 0.18 - homeRight;
    y = panel.offsetTop + panel.offsetHeight - homeBottom;
  } else if (panel.offsetTop - h * 0.48 > 76) {
    x = panel.offsetLeft + panel.offsetWidth - 24 - homeRight;
    y = panel.offsetTop + h * 0.52 - homeBottom;
  } else {
    // No room above the window either (it would put him under the header): he steps out to the right.
    x = w * 1.3;
    y = 0;
  }
  pkb.style.setProperty('--ox', `${Math.round(x)}px`);
  pkb.style.setProperty('--oy', `${Math.round(y)}px`);
}

function onChatChange() {
  if (!pkb) return;
  if (isOpen()) {
    pkb.classList.remove('tuck');
    requestAnimationFrame(() => {
      place();
      setState('chat-open');
    });
  } else if (getState() === 'chat-open') setState('idle');
}

function openChat() {
  if (!toggle) return;
  if (isOpen()) document.querySelector<HTMLTextAreaElement>('[data-chat-input]')?.focus();
  else toggle.click();
}

function wire() {
  if (!pkb || !toggle) return;
  new MutationObserver(onChatChange).observe(toggle, { attributes: true, attributeFilter: ['aria-expanded'] });
  addEventListener('resize', () => getState() === 'chat-open' && place(), { passive: true });

  pkb.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (t.closest('.pkb-hit, [data-pkb-say]')) openChat();
  });
  // Mouse on him: he leans in and the bubble shows. Touch goes straight to the click.
  pkb.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || isOpen()) return;
    if ((e.target as Element).closest('.pkb-hit, [data-pkb-say]')) {
      if (pkbSay && getState() !== 'greeting') pkbSay.textContent = GREETING;
      setState('interacting');
    }
  });
  pkb.addEventListener('pointerout', (e) => {
    const to = e.relatedTarget as Element | null;
    if (to?.closest('.pkb-hit, [data-pkb-say]')) return;
    if (getState() === 'interacting') setState('idle');
  });

  // Tuck away while the page scrolls, back a moment after it stops.
  let tuckTimer = 0;
  addEventListener(
    'scroll',
    () => {
      if (calm() || !atHome() || getState() === 'interacting') return;
      pkb.classList.add('tuck');
      clearTimeout(tuckTimer);
      tuckTimer = window.setTimeout(() => pkb.classList.remove('tuck'), 900);
    },
    { passive: true },
  );

  // Pause the float and blink while the tab is hidden.
  document.addEventListener('visibilitychange', () => pkb.classList.toggle('paused', document.hidden));

  // His eyes follow the mouse (mouse only).
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let px = 0,
      py = 0,
      queued = false;
    addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType !== 'mouse') return;
        px = e.clientX;
        py = e.clientY;
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          if (calm() || getState() === 'away') return pkb.style.removeProperty('--pkb-look');
          const r = pkb.getBoundingClientRect();
          const dx = px - (r.left + r.width / 2);
          const dy = py - (r.top + r.height * 0.38);
          const k = Math.min(1, Math.hypot(dx, dy) / 220);
          const a = Math.atan2(dy, dx);
          pkb.style.setProperty('--pkb-look', `${(Math.cos(a) * 1.5 * k).toFixed(2)}px ${(Math.sin(a) * 1.2 * k).toFixed(2)}px`);
        });
      },
      { passive: true },
    );
  }
}

async function arrive() {
  if (!pkb) return;
  if (isOpen()) {
    onChatChange();
    return;
  }
  await wait(calm() ? 0 : 2500);
  if (isOpen()) return onChatChange();
  setState('peek');
  await wait(calm() ? 0 : 900);
  if (getState() !== 'peek') return;
  setState('idle');
  // The greeting, once per visit (the same note the plain hello used; listed on /privacy).
  let said = false;
  try {
    said = sessionStorage.getItem('pk-chat-hello') === '1';
    sessionStorage.setItem('pk-chat-hello', '1');
  } catch {}
  if (!said) await greet();
}

/* ---------- Fallback face and the button's own moves ---------- */

async function buttonMove(name: Move) {
  if (!toggle) return;
  toggle.classList.add(`act-${name}`);
  await wait(name === 'look' ? 2200 : 1000);
  toggle.classList.remove(`act-${name}`);
}

async function peek(from: 'top' | 'right') {
  if (!buddy || !buddySay) return;
  buddySay.textContent = pick(LINES);
  buddy.dataset.from = from;
  if (from === 'top') buddy.style.setProperty('--x', `${Math.round(25 + Math.random() * 50)}vw`);
  else buddy.style.setProperty('--y', `${Math.round(25 + Math.random() * 40)}vh`);
  buddy.classList.add('show');
  await wait(3600);
  buddy.classList.remove('show');
}

async function act() {
  if (!document.hidden && !isOpen() && !calm()) {
    count++;
    if (mascot) {
      if (getState() === 'idle') {
        const move = pick(['wave', 'greet', 'greet', ...MOVES] as const);
        if (move === 'wave') await play('wave', 2600);
        else if (move === 'greet') await greet(pick(LINES));
        else await buttonMove(move);
      }
    } else {
      // About half the moves are peeks; phones get only the right-side peek (the top has the header there).
      const choices: string[] = [...MOVES, 'right', 'right'];
      if (!narrow()) choices.push('top', 'top');
      const move = pick(choices);
      if (move === 'top' || move === 'right') await peek(move);
      else await buttonMove(move as Move);
    }
  }
  if (count < 10) window.setTimeout(act, 14000 + Math.random() * 12000);
}

async function start() {
  if (!toggle) return;
  if (buddy) {
    buddy.addEventListener('click', () => {
      buddy.classList.remove('show');
      toggle.click();
    });
  }
  mascot = await mount();
  if (mascot) {
    wire();
    void arrive();
  }
  window.setTimeout(act, 14000);
}

void start();

export {};
