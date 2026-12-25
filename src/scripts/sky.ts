/**
 * Scroll colours: cross-fades the background scenes in Sky.astro as the page scrolls. On the home page each section has
 * its own scene; other pages move one scene on for about every screen and a half. Work happens only while scrolling,
 * once per frame, and only the opacity of the two scenes in play changes. Off (still washes) with reduced motion or the
 * Motion switch off.
 */
type Stack = { layers: HTMLElement[]; sections: HTMLElement[]; tops: number[]; shown: number };

const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const home = !!document.querySelector('[data-sky="zone"]');

const stacks: Stack[] = [...document.querySelectorAll<HTMLElement>('[data-sky]')].map((el) => ({
  layers: [...el.children] as HTMLElement[],
  sections:
    el.dataset.sky === 'zone'
      ? [...el.parentElement!.querySelectorAll<HTMLElement>(':scope > section')]
      : home
        ? [...document.querySelectorAll<HTMLElement>('main > section')]
        : [],
  tops: [],
  shown: -1,
}));

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

function measure() {
  for (const s of stacks) s.tops = s.sections.map((el) => el.getBoundingClientRect().top + scrollY);
}

function paint() {
  const vh = innerHeight;
  for (const s of stacks) {
    const last = s.layers.length - 1;
    let at = scrollY / (vh * 1.5);
    if (s.tops.length) {
      // Each section's scene fades in while its top edge crosses the middle of the screen.
      const eye = scrollY + vh * 0.55;
      at = 0;
      for (let i = 1; i < s.tops.length; i++) at += smooth((eye - s.tops[i]) / (vh * 0.8) + 0.5);
    }
    at = Math.min(last, Math.max(0, at));
    if (Math.abs(at - s.shown) < 0.002) continue;
    s.shown = at;
    const low = Math.floor(at);
    s.layers.forEach((el, i) => {
      const o = i === low ? 1 - (at - low) : i === low + 1 ? at - low : 0;
      el.style.opacity = o.toFixed(3);
      el.style.visibility = o > 0 ? 'visible' : 'hidden';
    });
  }
}

let queued = false;
const onScroll = () => {
  if (queued || !root.classList.contains('sky-on')) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    paint();
  });
};

function apply() {
  const on = !reduce.matches && root.dataset.motion !== 'off';
  if (on) {
    measure();
    paint();
  }
  root.classList.toggle('sky-on', on);
}

if (stacks.length) {
  apply();
  addEventListener('scroll', onScroll, { passive: true });
  new ResizeObserver(() => {
    measure();
    onScroll();
  }).observe(document.body);
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ['data-motion'] });
  reduce.addEventListener('change', apply);
}

export {};
