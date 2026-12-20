/**
 * PK Buddy and the Ask us button's own moves (founder-requested, Dec 2026). Loaded after page load, when the browser
 * is idle (ChatWidget.astro). Plain script and CSS: no React (it would cost ~68 KB on every page, see CLAUDE.md) and
 * no Rive (a new dependency plus an animation file). Nothing here re-renders: a state is one data attribute.
 *
 * PK Buddy is the mascot drawn in public/pk-buddy.svg, fetched here and put inside his button. He stands at the
 * bottom right, peeking in from the edge just behind the Ask us button. States (data-state on .pkb; the CSS moves him):
 *   away         off screen, before he arrives;
 *   peek         slides in, head tilted, looking at the visitor;
 *   idle         breathes, blinks at random, small head movement;
 *   greeting     head tilt and a speech bubble (with a wave unless data-nowave);
 *   wave         waves (the arm only, never the whole body);
 *   point        points at Ask us, which gets a soft blue light;
 *   interacting  the mouse is on him: leans in, eyebrows up;
 *   chat-open    the chat window is open: he stands beside it, still;
 *   return       going back to his place after the chat closes.
 * One bubble at a time. The first page of a visit gets the short intro: "Hey! Need a hand?" with a wave, later
 * "Looking to build something awesome?", later still he points at Ask us ("Let's talk about your project!"). Other pages
 * of the same visit get no greetings (sessionStorage pk-chat-hello, listed on /privacy). Opening the chat shows
 * "Hi! I'm PK Buddy. What are you looking to build?" beside it, when there is room.
 *
 * His button opens the chat by clicking Ask us, so the chat code (chat.ts, /api/chat) is untouched. Eyes and head turn
 * toward the mouse only when it is near him. He tucks further out while the page scrolls. Nothing moves with reduced
 * motion or the Motion switch off (he still shows, and the first greeting shows without movement). Blinking and the
 * idle loops stop while the tab is hidden. If the drawing can't load, the earlier small face peeks in instead.
 */
const toggle = document.querySelector<HTMLButtonElement>('[data-chat-toggle]');
const root = document.querySelector<HTMLElement>('[data-chat]');
const panel = document.getElementById('chat-panel');
const buddy = document.querySelector<HTMLElement>('[data-buddy]');
const buddySay = buddy?.querySelector<HTMLElement>('[data-buddy-say]');
const pkb = document.querySelector<HTMLElement>('[data-pkb]');
const pkbSay = pkb?.querySelector<HTMLElement>('[data-pkb-say]');
const pkbBtn = pkb?.querySelector<HTMLButtonElement>('[data-pkb-btn]');
const fig = pkb?.querySelector<HTMLElement>('[data-pkb-fig]');

const calm = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
const narrow = () => innerWidth < 640;
const isOpen = () => toggle?.getAttribute('aria-expanded') === 'true';
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const HELLO = 'Hey! Need a hand?';
const BUILD = 'Looking to build something awesome?';
const POINT = "Let's talk about your project!";
const OPENED = "Hi! I'm PK Buddy. What are you looking to build?";
const LINES = ['Need help?', 'Ask me anything', 'Questions about price?', 'Stuck? Ask me', 'Hi there!'];
const MOVES = ['hop', 'wiggle', 'look', 'spin'] as const;
type Move = (typeof MOVES)[number];
type State = 'away' | 'peek' | 'idle' | 'greeting' | 'wave' | 'point' | 'interacting' | 'chat-open' | 'return';

let mascot = false;
let count = 0;
let gen = 0; // bumped when the chat opens or closes: any scripted sequence still running stops

/* ---------- PK Buddy ---------- */

const getState = () => (pkb?.dataset.state ?? 'away') as State;
const setState = (s: State) => {
  if (pkb) pkb.dataset.state = s;
};
const atHome = () => !['away', 'chat-open'].includes(getState());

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

// The one speech bubble. A new line replaces the old one.
let sayTimer = 0;
function say(text: string | null, ms = 4200) {
  if (!pkb || !pkbSay) return;
  clearTimeout(sayTimer);
  if (!text) {
    pkb.classList.remove('saying');
    return;
  }
  pkbSay.textContent = text;
  pkb.classList.add('saying');
  sayTimer = window.setTimeout(() => pkb.classList.remove('saying'), ms);
}

// One scripted beat: a state (and a line) for a while, then back to idle. False if something took over meanwhile.
async function beat(g: number, s: State, line: string | null, ms: number, wave = true) {
  if (!pkb || !toggle || g !== gen || isOpen() || getState() === 'interacting') return false;
  pkb.toggleAttribute('data-nowave', !wave);
  setState(s);
  if (line) say(line, ms);
  if (s === 'point') toggle.classList.add('pkb-pointed');
  await wait(ms);
  toggle.classList.remove('pkb-pointed');
  if (getState() === s) setState('idle');
  return g === gen;
}
const rest = async (g: number, ms: number) => {
  await wait(ms);
  return g === gen && !isOpen() && !document.hidden;
};

// Beside the chat window: to its left when there is room, otherwise peeking over its top edge (the window sits in
// front of him, so his lower half is hidden), otherwise out of the way. offset* ignore transforms, so the window's
// opening animation and his own position don't skew the numbers.
function place(): 'left' | 'top' | 'out' {
  if (!pkb || !panel || panel.hidden) return 'out';
  const w = pkb.offsetWidth;
  const h = pkb.offsetHeight;
  const homeRight = pkb.offsetLeft + w;
  const homeBottom = pkb.offsetTop + h;
  let x: number;
  let y: number;
  let side: 'left' | 'top' | 'out';
  if (panel.offsetLeft >= w * 0.85 + 16) {
    x = panel.offsetLeft + w * 0.14 - homeRight;
    y = panel.offsetTop + panel.offsetHeight - homeBottom;
    side = 'left';
  } else if (panel.offsetTop - h * 0.5 > 76) {
    x = panel.offsetLeft + panel.offsetWidth - 20 - homeRight;
    y = panel.offsetTop + h * 0.5 - homeBottom;
    side = 'top';
  } else {
    x = w * 1.3;
    y = 0;
    side = 'out';
  }
  pkb.style.setProperty('--ox', `${Math.round(x)}px`);
  pkb.style.setProperty('--oy', `${Math.round(y)}px`);
  return side;
}

function onChatChange() {
  if (!pkb || !toggle) return;
  gen++;
  toggle.classList.remove('pkb-pointed');
  pkb.classList.remove('tuck');
  pkbBtn?.setAttribute('aria-expanded', String(isOpen()));
  if (isOpen()) {
    requestAnimationFrame(() => {
      const side = place();
      setState('chat-open');
      if (side === 'left') say(OPENED, 4600);
      else say(null);
    });
  } else if (getState() === 'chat-open') {
    say(null);
    setState('return');
    window.setTimeout(() => getState() === 'return' && setState('idle'), 950);
  }
}

function openChat() {
  if (!toggle) return;
  if (isOpen()) document.querySelector<HTMLTextAreaElement>('[data-chat-input]')?.focus();
  else toggle.click();
}

// Blinks at irregular times, now and then twice.
function blinkLoop() {
  window.setTimeout(() => {
    if (pkb && !document.hidden && !calm() && getState() !== 'away') {
      const blink = () => {
        pkb.classList.add('blink');
        window.setTimeout(() => pkb.classList.remove('blink'), 130);
      };
      blink();
      if (Math.random() < 0.22) window.setTimeout(blink, 280);
    }
    blinkLoop();
  }, 2200 + Math.random() * 4600);
}

function wire() {
  if (!pkb || !toggle) return;
  new MutationObserver(onChatChange).observe(toggle, { attributes: true, attributeFilter: ['aria-expanded'] });
  addEventListener('resize', () => getState() === 'chat-open' && place(), { passive: true });

  pkbBtn?.addEventListener('click', openChat);
  pkbSay?.addEventListener('click', openChat);

  // Mouse on him: he leans in. Touch goes straight to the click.
  const onHim = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('.pkb-hit, [data-pkb-say]');
  pkb.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || isOpen() || !onHim(e.target)) return;
    if (['idle', 'peek', 'return'].includes(getState())) setState('interacting');
  });
  pkb.addEventListener('pointerout', (e) => {
    if (onHim(e.relatedTarget)) return;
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

  // Pause the idle loops while the tab is hidden.
  document.addEventListener('visibilitychange', () => pkb.classList.toggle('paused', document.hidden));

  // Eyes and head turn toward the mouse only while it is near him (he doesn't follow it around the page).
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
          const r = pkb.getBoundingClientRect();
          const dx = px - (r.left + r.width * 0.5);
          const dy = py - (r.top + r.height * 0.36);
          const d = Math.hypot(dx, dy);
          if (calm() || !atHome() || getState() === 'point' || d > 320) {
            pkb.style.removeProperty('--pkb-look');
            pkb.style.removeProperty('--pkb-turn');
            return;
          }
          const k = Math.min(1, d / 160);
          const a = Math.atan2(dy, dx);
          pkb.style.setProperty('--pkb-look', `${(Math.cos(a) * 1.6 * k).toFixed(2)}px ${(Math.sin(a) * 1.3 * k).toFixed(2)}px`);
          pkb.style.setProperty('--pkb-turn', `${Math.max(-3, Math.min(3, (dx / 320) * 3)).toFixed(2)}deg`);
        });
      },
      { passive: true },
    );
  }
  blinkLoop();
}

async function arrive() {
  if (!pkb) return;
  if (isOpen()) return onChatChange();
  const g = gen;
  await wait(calm() ? 0 : 1600);
  if (g !== gen || isOpen()) return;
  setState('peek');
  await wait(calm() ? 0 : 1400);
  if (g !== gen || getState() !== 'peek') return;
  setState('idle');

  // The intro, once per visit.
  let said = false;
  try {
    said = sessionStorage.getItem('pk-chat-hello') === '1';
    sessionStorage.setItem('pk-chat-hello', '1');
  } catch {}
  if (said) return;
  if (calm()) return say(HELLO, 6000);
  if (!(await rest(g, 600))) return;
  if (!(await beat(g, 'greeting', HELLO, 4200))) return;
  if (!(await rest(g, 9000))) return;
  if (!(await beat(g, 'greeting', BUILD, 4200, false))) return;
  if (!(await rest(g, 11000))) return;
  await beat(g, 'point', POINT, 4800);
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

// Now and then something small, without words: he waves, or the button hops, wiggles, looks around or spins.
async function act() {
  if (!document.hidden && !isOpen() && !calm()) {
    count++;
    if (mascot) {
      if (getState() === 'idle' && !pkb?.classList.contains('saying')) {
        const move = pick(['wave', 'wave', ...MOVES] as const);
        if (move === 'wave') await beat(gen, 'wave', null, 2900);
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
  if (count < (mascot ? 6 : 10)) window.setTimeout(act, (mascot ? 20000 : 14000) + Math.random() * 12000);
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
  window.setTimeout(act, mascot ? 40000 : 14000);
}

void start();

export {};
