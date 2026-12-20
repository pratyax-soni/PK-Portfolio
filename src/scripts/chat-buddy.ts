/**
 * The Ask us buddy (founder-requested, Dec 2026): every so often the chat button does something small on its own,
 * so it doesn't just sit in the corner. Picks at random:
 *   - hop, wiggle, look around or spin (the button itself);
 *   - peek down from the top of the screen, or in from the right edge, with a short line ("Need help?").
 * Clicking a peek opens the chat. Runs only while the tab is visible and the chat is closed; at most 10 moves per
 * page; the first after ~12 s, then every 14–26 s. Nothing at all with reduced motion or the header Motion switch off.
 * Loaded after page load, when the browser is idle (ChatWidget.astro). Transform/opacity only.
 */
const toggle = document.querySelector<HTMLButtonElement>('[data-chat-toggle]');
const buddy = document.querySelector<HTMLElement>('[data-buddy]');
const say = buddy?.querySelector<HTMLElement>('[data-buddy-say]');

const calm = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
const narrow = () => innerWidth < 640;
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const LINES = ['Need help?', 'Ask me anything', 'Questions about price?', 'Stuck? Ask me', 'Hi there!'];
const MOVES = ['hop', 'wiggle', 'look', 'spin'] as const;

let count = 0;

async function buttonMove(name: (typeof MOVES)[number]) {
  if (!toggle) return;
  toggle.classList.add(`act-${name}`);
  await wait(name === 'look' ? 2200 : 1000);
  toggle.classList.remove(`act-${name}`);
}

async function peek(from: 'top' | 'right') {
  if (!buddy || !say) return;
  say.textContent = pick(LINES);
  buddy.dataset.from = from;
  if (from === 'top') buddy.style.setProperty('--x', `${Math.round(25 + Math.random() * 50)}vw`);
  else buddy.style.setProperty('--y', `${Math.round(25 + Math.random() * 40)}vh`);
  buddy.classList.add('show');
  await wait(3600);
  buddy.classList.remove('show');
}

async function act() {
  const open = toggle?.getAttribute('aria-expanded') === 'true';
  if (!document.hidden && !open && !calm()) {
    count++;
    // About half the moves are peeks; phones get only the right-side peek (the top has the header there).
    const choices: string[] = [...MOVES, 'right', 'right'];
    if (!narrow()) choices.push('top', 'top');
    const move = pick(choices);
    if (move === 'top' || move === 'right') await peek(move);
    else await buttonMove(move as (typeof MOVES)[number]);
  }
  if (count < 10) window.setTimeout(act, 14000 + Math.random() * 12000);
}

if (toggle && buddy) {
  buddy.addEventListener('click', () => {
    buddy.classList.remove('show');
    toggle.click();
  });
  window.setTimeout(act, 12000);
}

export {};
