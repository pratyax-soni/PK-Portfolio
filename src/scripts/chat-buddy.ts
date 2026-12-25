/**
 * PK Buddy and the Ask us button's own moves (founder-requested, Dec 2026). Loaded after page load, when the browser
 * is idle (ChatWidget.astro). Plain script and CSS: no React (it would cost ~68 KB on every page, see CLAUDE.md) and
 * no Rive (a new dependency plus an animation file). Nothing here re-renders: a state is one data attribute.
 *
 * PK Buddy is the 3D robot mascot (pictures in public/pk-bot.webp, drawn by pk-bot.ts on the canvas in his button). His
 * home is on top of the Ask us button, but he is a live companion (founder-requested, Dec 2026): scrolling carries him along
 * and he flies to the part you stop at; he goes to what you point at and reads it with his hologram; clicks make him jump;
 * he keeps you company beside a form field. Left alone, he wanders. The phone menu, the chat or Motion off send him
 * home at once (see goHome).
 * States (data-state on .pkb; class roam while out):
 *   away         off screen, before he arrives;
 *   peek         slides in, looking at the visitor;
 *   idle         blinks at random, glances around; after 2 minutes without any input he naps (first movement wakes him);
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
 * mouse wherever it is. Nothing moves with reduced motion or the
 * Motion switch off (he still shows, and the first greeting shows without movement). Everything stops while the tab is
 * hidden. If his pictures can't load, the earlier small face peeks in instead.
 */
import { createBot, type Arm, type Bot, type Face } from './pk-bot';
import { createFlight, createHolo, type Flight } from './pk-flight';
import { findSpot, gap, type Spot } from './pk-roam';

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
const holoBox = document.querySelector<HTMLElement>('[data-pkb-holo]');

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
const NICE = ['Nice, right?', 'Let me read this', 'Good choice', 'Ooh, this one', 'Ask me about this'];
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
    if (!bot || !pkbBtn) return false;
    flight = createFlight(pkb, pkbBtn, inFlight);
    if (holoBox) holo = createHolo(holoBox);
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
        if (getState() === 'idle' && !acting && performance.now() - lastInput > 120000) {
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
  if (pkb?.classList.contains('asleep')) {
    setState(getState());
    void play([turn(0), turn(0, -16), turn(0)], 380, trip);
  }
}

function wire() {
  if (!pkb || !toggle) return;
  new MutationObserver(onChatChange).observe(toggle, { attributes: true, attributeFilter: ['aria-expanded'] });
  let width = innerWidth;
  addEventListener(
    'resize',
    () => {
      if (getState() === 'chat-open') place();
      else if (innerWidth !== width) goHome(); // not for a phone's address bar, which only changes the height
      width = innerWidth;
    },
    { passive: true },
  );
  new MutationObserver(() => goHome()).observe(document.documentElement, {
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

  follow();

  // Pause the idle loops while the tab is hidden.
  document.addEventListener('visibilitychange', () => pkb.classList.toggle('paused', document.hidden));

  lifeLoop();
}

async function arrive() {
  if (!pkb) return;
  if (isOpen()) return onChatChange();
  const g = gen;
  await wait(calm() ? 0 : 700);
  if (g !== gen || isOpen()) return;
  setState('peek');
  await wait(calm() ? 0 : 1000);
  if (g !== gen || getState() !== 'peek') return;
  setState('idle');

  // The intro, once per visit.
  let said = false;
  try {
    said = sessionStorage.getItem('pk-chat-hello') === '1';
    sessionStorage.setItem('pk-chat-hello', '1');
  } catch {}
  if (said) return void roam(g, 1500);
  pointed = false;
  if (calm()) {
    say(HELLO, 6000);
    return void roam(g, 6000);
  }
  void roam(g, 5200, true);
  await wait(400);
  if (!roaming) await beat(g, 'greeting', HELLO, 3600);
}

/* ---------- Flying around the page ---------- */

let roaming = false; // he is out, away from his place on the Ask us button
let acting = false; // he is busy with something: blinking, glancing and looking at the mouse wait
let trip = 0; // bumped by every new thing to do; whatever he was doing before sees it and stops
let mouse: { x: number; y: number } | null = null;
let flight: Flight | null = null;
let holo: ReturnType<typeof createHolo> | null = null;
let trick: Animation | null = null;
let pointed = true;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const live = () => !!bot && !!flight && !calm() && !isOpen() && !document.hidden && atHome() &&
  !document.documentElement.hasAttribute('data-menu-open');

// Called every frame while he moves: jets, and his head turned where he is going.
function inFlight(vx: number, vy: number, speed: number) {
  const fast = speed > 90;
  if (pkb!.classList.contains('flying') !== fast) {
    pkb!.classList.toggle('flying', fast);
    bot?.jets(fast);
  }
  if (fast) bot?.look(vx / 700, -vy / 900);
}

function takeOff() {
  if (roaming || !pkb) return;
  const m = new DOMMatrixReadOnly(getComputedStyle(pkb).transform);
  roaming = true;
  pkb.classList.add('roam');
  flight!.start(m.m41, m.m42);
}
const fly = (left: number, top: number, end = 0) => {
  takeOff();
  return flight!.go(left - pkb!.offsetLeft, top - pkb!.offsetTop, end);
};

// Drops everything and slides back to his place (a CSS transition from wherever he is, even in mid-air).
function goHome() {
  trip++;
  holo?.off();
  trick?.cancel();
  acting = false;
  if (!pkb || !roaming) return;
  roaming = false;
  side = 1;
  pkb.classList.remove('roam', 'flying', 'on-left', 'asleep', 'through');
  flight?.stop();
  fx?.classList.remove('show');
  bot?.jets(false);
  say(null);
  if (getState() !== 'chat-open') setState('idle');
}

// Stops what he is doing and starts something new. The number tells the new thing when it is itself replaced.
function begin() {
  holo?.off();
  trick?.cancel();
  fx?.classList.remove('show');
  pkb?.classList.remove('asleep', 'through');
  bot?.arm('rest');
  toggle?.classList.remove('pkb-pointed');
  if (getState() !== 'idle') setState('idle');
  acting = true;
  return ++trip;
}
function landed(spot: Spot) {
  if (!pkb) return;
  side = spot.x + pkb.offsetWidth / 2 < innerWidth / 2 ? -1 : 1;
  pkb.classList.toggle('on-left', side < 0);
  pkb.classList.toggle('through', !!spot.through);
}
const eyes = () => {
  const r = pkb!.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height * 0.35 };
};
const lookAt = (x: number, y: number) => {
  const e = eyes();
  bot?.look((x - e.x) / 330, -(y - e.y) / 300);
};

// Where a thing really is: for a heading or a paragraph the words, not the full-width row.
function boxOf(el: Element) {
  if (!el.matches('h1, h2, h3, h4, p')) return el.getBoundingClientRect();
  const words = document.createRange();
  words.selectNodeContents(el);
  return words.getBoundingClientRect();
}

type Why = 'scroll' | 'point' | 'field' | 'build' | 'built';
let seen: Element | null = null; // the last thing he read

// Goes to a part of the page and takes an interest in it.
async function attend(el: Element, why: Why) {
  if (!pkb || !bot || !live()) return;
  const t = begin();
  const box = boxOf(el);
  const [w, h] = [pkb.offsetWidth, pkb.offsetHeight];
  const now = pkb.getBoundingClientRect();
  // Already beside it, and in nobody's way: he only turns to it.
  const stay: Spot = { x: pkb.offsetLeft + here().x, y: pkb.offsetTop + here().y, kind: 'float', lean: 0 };
  const settled = roaming && flight!.speed < 60 && gap(now, box) < 170;
  let spot = settled ? findSpot(w, h, { only: stay }) : null;
  if (!spot) spot = findSpot(w, h, { mouse, near: box });
  if (!spot) return goHome(); // no free place on the screen
  bot.face('happy');
  if (!(await fly(spot.x, spot.y, spot.lean)) || t !== trip) return;
  landed(spot);
  const r = boxOf(el);
  lookAt(r.left + r.width / 2, r.top + r.height / 2);
  if (why === 'build') {
    // Reads the scene again and again until the sample app is ready ('pk:build' done or stop moves him on).
    say(narrow() ? null : 'Building it now', 2600);
    while (t === trip) {
      bot.face('open');
      holo?.scan(eyes(), boxOf(el), 1400);
      await wait(1500);
    }
    return;
  }
  if (why === 'built') {
    bot.face('star');
    puff('✦');
    if (!narrow()) say('Here it is! Want this for real?', 4200);
    await play([turn(0), turn(0, 5), turn(-180, -46), turn(-360, 0)], 950, t);
    await wait(1400);
  } else if (why === 'field') {
    bot.face('happy');
  } else if (el.matches('.btn, button')) {
    bot.face('star');
    puff('✦');
    await play([turn(0), turn(-5, -12), turn(0), turn(5, -7), turn(0)], 700, t);
    await wait(500);
  } else if (el !== seen) {
    seen = el;
    bot.face('open');
    holo?.scan(eyes(), r);
    dispatchEvent(new CustomEvent('pkb:scan', { detail: el })); // the home page's 3D scene opens (hero3d.ts)
    if (!narrow() && Math.random() < 0.25) say(pick(NICE), 2400);
    await wait(1500);
    if (t !== trip) return;
    bot.face('happy');
    bot.blink();
    await wait(500);
  }
  if (t === trip) acting = false;
}
const here = () => {
  const m = new DOMMatrixReadOnly(getComputedStyle(pkb!).transform);
  return { x: m.m41, y: m.m42 };
};

const FIELD = 'input:not([type="checkbox"], [type="radio"], [type="hidden"]), textarea, select';
const THINGS = 'main :is(a, button, h1, h2, h3, h4, p, li, article, figure, img, canvas)';
const HEADS = 'main :is(h1, h2, h3, figure, article)';

// What the visitor has just scrolled to: the heading or picture nearest to where people read.
function inView(): Element | null {
  let best: Element | null = null;
  let near = innerHeight * 0.42;
  for (const el of document.querySelectorAll(HEADS)) {
    const r = el.getBoundingClientRect();
    if (r.width < 40 || r.top < 60 || r.top > innerHeight - 60) continue;
    const d = Math.abs(r.top + Math.min(r.height, 160) / 2 - innerHeight * 0.4);
    if (d < near) [best, near] = [el, d];
  }
  return best;
}

// Everything he does because the visitor did something.
function follow() {
  if (!pkb) return;

  // Scrolling: the page carries him, he catches up along the nearest edge and leads the way; when it stops he goes to
  // what is now being read.
  let lastY = scrollY;
  let stopTimer = 0;
  let riding = false;
  addEventListener(
    'scroll',
    () => {
      const dy = scrollY - lastY;
      lastY = scrollY;
      if (!dy || !live()) return;
      const field = document.activeElement?.matches(FIELD);
      if (field && narrow()) return goHome();
      if (!riding) {
        riding = true;
        begin();
        say(null);
      } else if (getState() !== 'idle') begin();
      const [w, h] = [pkb.offsetWidth, pkb.offsetHeight];
      const vw = document.documentElement.clientWidth;
      const right = !roaming || pkb.offsetLeft + here().x + w / 2 > vw / 2;
      const y = innerHeight * (dy > 0 ? 0.6 : 0.24) - h / 2;
      takeOff();
      flight!.push(clamp(-dy * 0.45, -120, 120), 60 - pkb.offsetTop, innerHeight - h - 20 - pkb.offsetTop);
      void fly(right ? vw - w * 0.72 : -w * 0.28, y, right ? -8 : 8);
      bot?.face(Math.abs(dy) > 70 ? 'joy' : 'happy');
      clearTimeout(stopTimer);
      stopTimer = window.setTimeout(() => {
        riding = false;
        if (!live()) return;
        const el = inView();
        if (el) void attend(el, 'scroll');
        else {
          acting = false;
          void wander(begin());
        }
      }, 170);
    },
    { passive: true },
  );

  // Pointing at something with the mouse: he comes over. A short pause first, so crossing the page doesn't call him.
  let dwell = 0;
  let over: Element | null = null;
  addEventListener(
    'pointerover',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      const t = e.target as Element;
      let el = t.closest?.(THINGS) ?? null;
      el = t.closest?.('[data-scene]') ?? el?.closest('main :is(a, button)') ?? el; // the whole link or button, not the words in it
      if (el === over) return;
      over = el;
      clearTimeout(dwell);
      if (!el) return;
      dwell = window.setTimeout(
        () => {
          if (riding || over !== el || getState() === 'interacting' || !live() || getSelection()?.toString()) return;
          if (document.activeElement?.matches(FIELD)) return;
          void attend(el, 'point');
        },
        el.matches('a, button') ? 110 : 260,
      );
    },
    { passive: true },
  );
  let queued = false;
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      mouse = { x: e.clientX, y: e.clientY };
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        near = !!mouse && !calm() && ['idle', 'interacting'].includes(getState());
        if (near && !acting && mouse) lookAt(mouse.x, mouse.y);
      });
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => {
    mouse = null;
    near = false;
  });

  // The visitor's own sample app (home page, sketch.ts): he builds it, then shows it.
  addEventListener('pk:build', (e) => {
    const state = (e as CustomEvent<string>).detail;
    const el = document.querySelector('[data-scene]');
    if (!el || !live()) return;
    if (state === 'stop') {
      begin();
      bot?.face('open');
      acting = false;
    } else void attend(el, state === 'start' ? 'build' : 'built');
  });

  // A click or tap anywhere: he looks there and jumps.
  addEventListener(
    'pointerdown',
    (e) => {
      if (!live() || riding || getState() !== 'idle' || (e.target as Element).closest?.('[data-chat]')) return;
      lookAt(e.clientX, e.clientY);
      bot?.face('happy');
      if (flight!.speed < 60) void play([turn(0), { transform: 'scale(1.08, 0.88)' }, turn(0, -20), turn(0)], 420, trip);
    },
    { passive: true },
  );

  // Forms: he stands beside the field, never on it, and nods along while the visitor types. Keyboard focus on anything
  // else moves him only if he is in the way.
  document.addEventListener('focusin', (e) => {
    const el = e.target as Element;
    if (pkb.contains(el) || !live()) return;
    if (el.matches(FIELD) && el.closest('main')) {
      if (narrow()) goHome();
      else void attend(el, 'field');
    } else if (el.matches(':focus-visible') && gap(pkb.getBoundingClientRect(), el.getBoundingClientRect()) < 8) goHome();
  });
  let nod = 0;
  document.addEventListener('input', (e) => {
    if (!live() || !roaming || flight!.speed > 60 || !(e.target as Element).closest('main')) return;
    if (performance.now() - nod < 260) return;
    nod = performance.now();
    bot?.face('happy');
    if (Math.random() < 0.3) bot?.blink();
    void play([turn(0), turn(Math.random() < 0.5 ? -3 : 3, -4), turn(0)], 240, trip);
  });
}

// A short movement of his whole body, on the spot.
async function play(frames: Keyframe[], ms: number, t: number) {
  if (!pkbBtn || t !== trip) return false;
  trick?.cancel();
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
};
let lastAct = '';
async function perform(t: number, only?: string[]) {
  if (!bot || t !== trip || getState() !== 'idle') return;
  const name = pick((only ?? Object.keys(ACTS)).filter((n) => n !== lastAct));
  lastAct = name;
  acting = true;
  await ACTS[name](t, bot);
  if (t !== trip) return;
  acting = false;
  if (getState() === 'idle') setState('idle');
}

const busyElsewhere = () => {
  const a = document.activeElement;
  return !!a?.matches(FIELD) || !!pkb?.contains(a) || !!getSelection()?.toString() || !!toggle?.matches(':hover');
};

// To a free place somewhere on the screen, and something small there.
async function wander(t: number, line: string | null = null) {
  if (!pkb || !live()) return;
  const spot = findSpot(pkb.offsetWidth, pkb.offsetHeight, { mouse, last: roaming ? pkb.getBoundingClientRect() : null });
  if (spot) {
    bot?.face('happy');
    if (!(await fly(spot.x, spot.y, spot.lean)) || t !== trip) return;
    landed(spot);
    // On a phone a bubble would sit on the text he is careful not to cover, so there he only acts.
    if (!narrow() && (line || Math.random() < 0.35)) say(line ?? pick(CHAT), line ? 4200 : 2600);
  }
  await perform(t, spot?.kind === 'edge' ? ['wave', 'search', 'love'] : undefined);
  if (t === trip) acting = false;
}

// When the visitor leaves him alone he finds something to do himself. Ends when the chat opens or closes (gen);
// onChatChange starts a new round.
async function roam(g: number, first: number, intro = false) {
  let pause = first;
  while (g === gen) {
    await wait(pause);
    if (g !== gen) return;
    pause = 700;
    if (!pkb || acting || !live() || getState() !== 'idle' || pkb.classList.contains('asleep') || busyElsewhere()) continue;
    if (performance.now() - lastInput < 3800) continue;
    const dice = Math.random();
    if (!pointed && !intro) {
      pointed = true;
      goHome();
      await wait(1100);
      if (!roaming) await beat(g, 'point', POINT, 4400);
    } else if (intro || dice < 0.6) await wander(begin(), intro ? BUILD : null);
    else if (dice < 0.92) await perform(begin());
    else goHome();
    intro = false;
    pause = 1500 + Math.random() * 2500;
  }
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
