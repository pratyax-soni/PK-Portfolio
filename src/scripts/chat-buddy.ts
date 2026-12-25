/**
 * PK Buddy and the Ask us button's own moves (founder-requested, Dec 2026). Loaded after page load, when the browser
 * is idle (ChatWidget.astro). Plain script and CSS: no React (it would cost ~68 KB on every page, see CLAUDE.md) and
 * no Rive (a new dependency plus an animation file). Nothing here re-renders: a state is one data attribute.
 *
 * PK Buddy is the 3D robot mascot (pictures in public/pk-bot.webp, drawn by pk-bot.ts on the canvas in his button). His
 * home is on top of the Ask us button. From there he wanders (founder-requested, Dec 2026): he flies to a few free spots
 * on the screen (pk-roam.ts picks them), does something small at each, and comes home for a rest. Scrolling, typing,
 * keyboard focus, the phone menu or the chat send him home at once. States (data-state on .pkb; class roam while out):
 *   away         off screen, before he arrives;
 *   peek         slides in, looking at the visitor;
 *   idle         blinks at random, glances around; after 2 minutes without any input he naps at home (first movement wakes him);
 *   greeting     happy eyes and a speech bubble (with a wave unless told otherwise);
 *   wave         waves;
 *   point        looks and points down at Ask us, which gets a soft blue light;
 *   interacting  the mouse is on him: leans in, laughing;
 *   chat-open    the chat window is open: star eyes, then he stands beside it, looking at it;
 *   return       going back to his place after the chat closes.
 * One bubble at a time. The first page of a visit gets the short intro: "Hey! Need a hand?" with a wave, later
 * "Looking to build something awesome?", and after his first trip he points at Ask us ("Let's talk about your project!"). Other pages
 * of the same visit get no greetings (sessionStorage pk-chat-hello, listed on /privacy). Opening the chat shows
 * "Hi! I'm PK Buddy. What are you looking to build?" beside it, when there is room.
 *
 * His button opens the chat by clicking Ask us, so the chat code (chat.ts, /api/chat) is untouched. He turns toward the
 * mouse only when it is near him. He tucks further out while the page scrolls. Nothing moves with reduced motion or the
 * Motion switch off (he still shows, and the first greeting shows without movement). Everything stops while the tab is
 * hidden. If his pictures can't load, the earlier small face peeks in instead.
 */
import { createBot, type Arm, type Bot, type Face } from './pk-bot';
import { findSpot, type Spot } from './pk-roam';

const toggle = document.querySelector<HTMLButtonElement>('[data-chat-toggle]');
const root = document.querySelector<HTMLElement>('[data-chat]');
const panel = document.getElementById('chat-panel');
const buddy = document.querySelector<HTMLElement>('[data-buddy]');
const buddySay = buddy?.querySelector<HTMLElement>('[data-buddy-say]');
const pkb = document.querySelector<HTMLElement>('[data-pkb]');
const pkbSay = pkb?.querySelector<HTMLElement>('[data-pkb-say]');
const pkbBtn = pkb?.querySelector<HTMLButtonElement>('[data-pkb-btn]');
const fig = pkb?.querySelector<HTMLCanvasElement>('[data-pkb-fig]');
const fx = pkb?.querySelector<HTMLElement>('[data-pkb-fx]');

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
const CHAT = ['Boo!', 'Nice view from here', 'Just looking around', 'Hi there!', 'Tap me to chat', 'Need help?', 'Wheee!'];
const MOVES = ['hop', 'wiggle', 'look', 'spin'] as const;
type Move = (typeof MOVES)[number];
type State = 'away' | 'peek' | 'idle' | 'greeting' | 'wave' | 'point' | 'interacting' | 'chat-open' | 'return';

let mascot = false;
let bot: Bot | null = null;
let count = 0;
let gen = 0; // bumped when the chat opens or closes: any scripted sequence still running stops

/* ---------- PK Buddy ---------- */

let side = 1; // 1 on the right half of the screen (he looks left, into the page), -1 on the left half
const getState = () => (pkb?.dataset.state ?? 'away') as State;
// What the robot does in each state: face, arm and where he looks (left/right, up/down; -1 to 1).
const POSES: Partial<Record<State, [Face, Arm, number, number]>> = {
  peek: ['open', 'rest', -0.45, 0],
  idle: ['open', 'rest', -0.25, 0],
  greeting: ['happy', 'wave', -0.2, 0.15],
  wave: ['happy', 'wave', -0.2, 0.1],
  point: ['open', 'point', -0.3, -1],
  interacting: ['joy', 'rest', 0, 0.1],
  'chat-open': ['open', 'rest', 0.6, 0.25],
  return: ['happy', 'rest', -0.2, 0],
};
const setState = (s: State, wave = true) => {
  if (!pkb) return;
  pkb.dataset.state = s;
  pkb.classList.remove('asleep');
  const pose = POSES[s];
  if (!pose) return;
  bot?.face(pose[0]);
  bot?.arm(wave ? pose[1] : 'rest');
  bot?.look(pose[2] * side, pose[3]);
};
const atHome = () => !['away', 'chat-open'].includes(getState());

async function mount(): Promise<boolean> {
  if (!pkb || !fig || !toggle) return false;
  try {
    bot = await createBot(fig, calm);
    if (!bot) return false;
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
  setState(s, wave);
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
// front of him, so only his head shows), otherwise out of the way. offset* ignore transforms, so the window's
// opening animation and his own position don't skew the numbers.
function place(): 'left' | 'top' | 'out' {
  if (!pkb || !panel || panel.hidden) return 'out';
  const w = pkb.offsetWidth;
  const h = pkb.offsetHeight;
  const homeRight = pkb.offsetLeft + w;
  const homeBottom = pkb.offsetTop + h;
  let x: number;
  let y: number;
  let at: 'left' | 'top' | 'out';
  if (panel.offsetLeft >= w + 16) {
    x = panel.offsetLeft - 6 - homeRight;
    y = panel.offsetTop + panel.offsetHeight - homeBottom;
    at = 'left';
  } else if (panel.offsetTop - h * 0.52 > 66) {
    x = panel.offsetLeft + panel.offsetWidth - 20 - homeRight;
    y = panel.offsetTop + h * 0.48 - homeBottom; // eyes and smile above the edge
    at = 'top';
  } else {
    x = w * 1.3;
    y = 0;
    at = 'out';
  }
  pkb.style.setProperty('--ox', `${Math.round(x)}px`);
  pkb.style.setProperty('--oy', `${Math.round(y)}px`);
  return at;
}

function onChatChange() {
  if (!pkb || !toggle) return;
  gen++;
  goHome();
  toggle.classList.remove('pkb-pointed');
  pkb.classList.remove('tuck');
  pkbBtn?.setAttribute('aria-expanded', String(isOpen()));
  if (isOpen()) {
    requestAnimationFrame(() => {
      const at = place();
      setState('chat-open');
      // On a phone he looks down over the window's edge, otherwise across at it.
      if (at === 'top') bot?.look(-0.2, -0.8);
      if (!calm()) {
        bot?.face('star');
        window.setTimeout(() => getState() === 'chat-open' && bot?.face('open'), 1300);
      }
      if (at === 'left') say(OPENED, 4600);
      else say(null);
    });
  } else if (getState() === 'chat-open') {
    say(null);
    setState('return');
    window.setTimeout(() => getState() === 'return' && setState('idle'), 950);
    void roam(gen, 5000);
  }
}

function openChat() {
  if (!toggle) return;
  if (isOpen()) document.querySelector<HTMLTextAreaElement>('[data-chat-input]')?.focus();
  else toggle.click();
}

// Blinks at irregular times, now and then twice, and sometimes glances somewhere else.
let near = false; // the mouse is close and he is looking at it
let lastInput = performance.now();
function lifeLoop() {
  window.setTimeout(
    () => {
      if (pkb && bot && !document.hidden && !calm() && getState() !== 'away') {
        if (getState() === 'idle' && !roaming && performance.now() - lastInput > 120000) {
          pkb.classList.add('asleep');
          bot.face('sleepy');
          bot.look(-0.15, -0.5);
        } else if (!pkb.classList.contains('asleep') && !acting) {
          bot.blink();
          if (Math.random() < 0.22) window.setTimeout(() => bot?.blink(), 280);
          if (getState() === 'idle' && !near && Math.random() < 0.45) {
            bot.look(-0.8 + Math.random() * 1.1, -0.4 + Math.random() * 0.8);
            window.setTimeout(() => getState() === 'idle' && !near && !acting && bot?.look(-0.25 * side, 0), 1500);
          }
        }
      }
      lifeLoop();
    },
    2200 + Math.random() * 4200,
  );
}
function awake() {
  lastInput = performance.now();
  if (pkb?.classList.contains('asleep')) setState(getState());
}

function wire() {
  if (!pkb || !toggle) return;
  new MutationObserver(onChatChange).observe(toggle, { attributes: true, attributeFilter: ['aria-expanded'] });
  addEventListener('resize', () => (getState() === 'chat-open' ? place() : goHome()), { passive: true });
  // Out of the way as soon as the visitor does something else: keyboard focus or typing, the menu, Motion off.
  document.addEventListener('focusin', (e) => !pkb.contains(e.target as Node) && goHome());
  new MutationObserver(goHome).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-motion', 'data-menu-open'],
  });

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

  for (const type of ['pointermove', 'pointerdown', 'keydown', 'scroll'] as const) addEventListener(type, awake, { passive: true });

  // Tuck away while the page scrolls, back a moment after it stops.
  let tuckTimer = 0;
  addEventListener(
    'scroll',
    () => {
      lastScroll = performance.now();
      if (calm() || !atHome()) return;
      if (!roaming && getState() === 'interacting') return;
      goHome();
      pkb.classList.add('tuck');
      clearTimeout(tuckTimer);
      tuckTimer = window.setTimeout(() => pkb.classList.remove('tuck'), 900);
    },
    { passive: true },
  );

  // Pause the idle loops while the tab is hidden.
  document.addEventListener('visibilitychange', () => pkb.classList.toggle('paused', document.hidden));

  // He turns toward the mouse only while it is near him (he doesn't follow it around the page).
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
        mouse = { x: px, y: py };
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          const r = pkb.getBoundingClientRect();
          const dx = px - (r.left + r.width * 0.5);
          const dy = py - (r.top + r.height * 0.42);
          const s = getState();
          if (calm() || !['idle', 'interacting'].includes(s) || Math.hypot(dx, dy) > 380) {
            if (near && s === 'idle' && !acting) bot?.look(-0.25 * side, 0);
            near = false;
            return;
          }
          near = true;
          if (acting) return;
          bot?.look(dx / 190, -dy / 170);
        });
      },
      { passive: true },
    );
  }
  lifeLoop();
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
  if (said) return void roam(g, 3000);
  pointed = false;
  if (calm()) {
    say(HELLO, 6000);
    return void roam(g, 6000);
  }
  if (!(await rest(g, 600))) return;
  if (!(await beat(g, 'greeting', HELLO, 4200))) return;
  void roam(g, 2500, true);
}

/* ---------- Wandering around the screen ---------- */

let roaming = false; // he is out, away from his place on the Ask us button
let acting = false; // a small act is running: blinking and glancing wait
let trip = 0; // bumped to call him back
let lastScroll = -1e4;
let mouse: { x: number; y: number } | null = null;
let flight: Animation | null = null;
let trick: Animation | null = null;

const here = () => {
  const m = new DOMMatrixReadOnly(getComputedStyle(pkb!).transform);
  return { x: m.m41, y: m.m42 };
};
const putAt = (x: number, y: number) => {
  pkb!.style.setProperty('--rx', `${x}px`);
  pkb!.style.setProperty('--ry', `${y}px`);
};
const lean = (deg: number) => pkb!.style.setProperty('--lean', `${deg}deg`);

// Drops everything and slides back to his place (CSS transition from wherever he is, even in mid-air).
function goHome() {
  trip++;
  if (!pkb || !roaming) return;
  const p = here();
  putAt(p.x, p.y);
  flight?.cancel();
  trick?.cancel();
  void pkb.offsetWidth;
  roaming = acting = false;
  side = 1;
  pkb.classList.remove('roam', 'flying', 'on-left', 'asleep', 'through');
  fx?.classList.remove('show');
  lean(0);
  bot?.jets(false);
  say(null);
  if (getState() !== 'chat-open') setState('idle');
}

// One flight along a soft arc: a small crouch, off with the jets on and leaning into the turn, then a soft landing.
async function fly(t: number, x: number, y: number, end = 0) {
  if (!pkb || !bot) return false;
  const from = here();
  const [dx, dy] = [x - from.x, y - from.y];
  const far = Math.hypot(dx, dy);
  const lift = Math.min(90, far * 0.2);
  acting = true;
  if (!(await play([{ transform: 'none' }, { transform: 'scale(1.06, 0.9)' }, { transform: 'none' }], 260, t))) return false;
  putAt(from.x, from.y);
  pkb.classList.add('roam', 'flying');
  roaming = true;
  void pkb.offsetWidth;
  bot.face('happy');
  bot.jets(true);
  bot.look(Math.max(-0.9, Math.min(0.9, dx / 260)), Math.max(-0.6, Math.min(0.6, -dy / 400)));
  lean(Math.max(-14, Math.min(14, dx / 24)));
  const frames = Array.from({ length: 25 }, (_, i) => {
    const k = i / 24;
    const e = (1 - Math.cos(Math.PI * k)) / 2;
    return { transform: `translate(${from.x + dx * e}px, ${from.y + dy * e - Math.sin(Math.PI * e) * lift}px)` };
  });
  flight = pkb.animate(frames, { duration: Math.min(2300, 750 + far * 1.25), fill: 'forwards' });
  try {
    await flight.finished;
  } catch {
    return false;
  }
  if (t !== trip) return false;
  putAt(x, y);
  flight.cancel();
  pkb.classList.remove('flying');
  bot.jets(false);
  lean(end);
  return play([{ transform: 'none' }, { transform: 'scale(1.07, 0.9)' }, { transform: 'scale(0.98, 1.03)' }, { transform: 'none' }], 420, t);
}

// A short movement of his whole body, on the spot.
async function play(frames: Keyframe[], ms: number, t: number) {
  if (!pkbBtn || t !== trip) return false;
  trick = pkbBtn.animate(frames, { duration: ms, easing: 'ease-in-out' });
  try {
    await trick.finished;
  } catch {
    return false;
  }
  return t === trip;
}
function puff(sign: string) {
  if (!fx) return;
  for (const i of fx.children) i.textContent = sign;
  fx.classList.remove('show');
  void fx.offsetWidth;
  fx.classList.add('show');
}

const turn = (deg: number, y = 0) => ({ transform: `translateY(${y}px) rotate(${deg}deg)` });
type Act = (t: number, b: Bot) => Promise<unknown>;
const ACTS: Record<string, Act> = {
  async wave(_, b) {
    b.face('happy');
    b.look(0, 0.1);
    b.arm('wave');
    await wait(2400);
    b.arm('rest');
  },
  async dance(t, b) {
    b.face('joy');
    for (let i = 0; i < 3 && t === trip; i++) {
      b.look(-0.6, 0.1);
      if (!(await play([turn(0), turn(-9, -5), turn(0)], 420, t))) return;
      b.look(0.6, 0.1);
      if (!(await play([turn(0), turn(9, -5), turn(0)], 420, t))) return;
    }
  },
  async flip(t, b) {
    b.face('joy');
    await play([turn(0), turn(0, 5), turn(-180, -46), turn(-360, 0)], 950, t);
    b.face('star');
    puff('✦');
    await wait(1200);
  },
  async love(t, b) {
    b.face('heart');
    b.look(0, 0.1);
    puff('♥');
    await play([turn(0), turn(-6), turn(6), turn(-4), turn(0)], 1300, t);
    await wait(900);
  },
  async search(t, b) {
    b.face('open');
    for (const [x, y] of [[-0.9, -0.3], [0.9, -0.3], [0.3, 0.8], [0, -0.8]] as const) {
      if (t !== trip) return;
      b.look(x, y);
      await wait(620);
    }
    b.blink();
  },
  async hops(t, b) {
    b.face('happy');
    b.look(0, 0.2);
    await play([turn(0), turn(-4, -20), turn(0), turn(4, -14), turn(0), turn(0, -7), turn(0)], 1200, t);
  },
  // Nods off, then wakes with a start.
  async nap(t, b) {
    b.face('sleepy');
    b.look(-0.1 * side, -0.6);
    pkb?.classList.add('asleep');
    await wait(3400);
    pkb?.classList.remove('asleep');
    if (t !== trip) return;
    b.face('open');
    b.look(0, 0.3);
    await play([turn(0), turn(0, -16), turn(0)], 380, t);
  },
};
let lastAct = '';
async function perform(t: number, only?: string[]) {
  if (!bot || t !== trip || getState() !== 'idle') return;
  const name = pick((only ?? Object.keys(ACTS)).filter((n) => n !== lastAct && !(n === 'nap' && pkb?.classList.contains('saying'))));
  lastAct = name;
  acting = true;
  await ACTS[name](t, bot);
  if (t !== trip) return;
  acting = false;
  if (getState() === 'idle') setState('idle');
}

const busyElsewhere = () => {
  const a = document.activeElement;
  return (
    !!a?.matches('input, textarea, select, [contenteditable]') ||
    !!pkb?.contains(a) ||
    document.documentElement.hasAttribute('data-menu-open') ||
    !!getSelection()?.toString()
  );
};
const canGo = () =>
  !calm() &&
  !document.hidden &&
  !isOpen() &&
  getState() === 'idle' &&
  !pkb?.classList.contains('asleep') &&
  !toggle?.matches(':hover') &&
  performance.now() - lastScroll > 1600 &&
  !busyElsewhere();

// Out to two to four spots, home, a rest, and again, for as long as the page is open. Ends when the chat opens or
// closes (gen); onChatChange starts a new round.
async function roam(g: number, first: number, intro = false) {
  let pause = first;
  while (g === gen) {
    await wait(pause);
    if (g !== gen) return;
    pause = 1000;
    if (!pkb || !canGo()) continue;
    const t = ++trip;
    let last: Spot | null = null;
    for (let left = 2 + Math.floor(Math.random() * 3); left > 0 && t === trip; left--) {
      const spot: Spot | null = canGo() ? findSpot(pkb.offsetWidth, pkb.offsetHeight, mouse, last) : null;
      if (!spot) break;
      last = spot;
      if (!(await fly(t, spot.x - pkb.offsetLeft, spot.y - pkb.offsetTop, spot.lean))) break;
      side = spot.x + pkb.offsetWidth / 2 < innerWidth / 2 ? -1 : 1;
      pkb.classList.toggle('on-left', side < 0);
      pkb.classList.toggle('through', !!spot.through);
      if (getState() !== 'interacting') setState('idle'); // the mouse may already be on him
      // On a phone a bubble would sit on the text he is careful not to cover, so there he only acts.
      if (intro && !narrow()) say(BUILD, 4200);
      else if (!narrow() && Math.random() < 0.35) say(pick(CHAT), 2600);
      intro = false;
      await perform(t, spot.kind === 'edge' ? ['wave', 'search', 'love'] : undefined);
      await wait(900 + Math.random() * 1600);
      while (t === trip && getState() !== 'idle') await wait(400); // someone is playing with him
    }
    if (t === trip && roaming) {
      const home = homePlace();
      side = 1;
      pkb.classList.remove('on-left', 'through');
      if (await fly(t, home.x, home.y)) {
        pkb.style.transition = 'none';
        pkb.classList.remove('roam');
        void pkb.offsetWidth;
        pkb.style.transition = '';
        roaming = acting = false;
        setState('idle');
        if (!pointed) {
          pointed = true;
          await beat(g, 'point', POINT, 4800);
        }
      }
    } else if (t === trip) await perform(t); // nowhere free to go: a small act at home
    acting = false;
    // Called back by a scroll: out again soon after. A finished trip: a longer rest.
    pause = t === trip ? 5000 + Math.random() * 5000 : 2200;
  }
}
let pointed = true;
function homePlace() {
  pkb!.style.transition = 'none';
  pkb!.classList.remove('roam');
  const p = here();
  pkb!.classList.add('roam');
  void pkb!.offsetWidth;
  pkb!.style.transition = '';
  return p;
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

// Now and then something small, without words: the button hops, wiggles, looks around or spins.
async function act() {
  if (!document.hidden && !isOpen() && !calm()) {
    count++;
    if (mascot) {
      if (roaming) await buttonMove(pick(MOVES)); // the button's own moves, while he isn't standing on it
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
