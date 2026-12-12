/**
 * Scroll motion (Motion One + one scroll listener). Mark elements in markup:
 *   data-reveal          fades and rises when it enters the viewport
 *   data-reveal-stagger  its direct children reveal one after another (a [data-reveal] inside a group
 *                        moves with its group item)
 *   data-parallax="n"    moves by n × its distance from the viewport centre (e.g. 0.06). Wide screens only.
 *   data-progress        gets --progress (0–1): how far the viewport has travelled through it. Drives the
 *                        process timeline's line.
 *
 * Content is only hidden when JS runs and motion is allowed (see global.css). With reduced motion,
 * no JS, or a script failure, everything is simply visible and still.
 */
import { animate } from 'motion/mini';
import { inView, stagger } from 'motion';

const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = [0.22, 1, 0.36, 1] as const;

function reveal(targets: Element[], staggered: boolean) {
  animate(
    targets,
    { opacity: [0, 1], transform: ['translate3d(0, 18px, 0)', 'translate3d(0, 0, 0)'] },
    { duration: 0.65, ease: EASE, delay: staggered ? stagger(0.07) : 0 },
  );
}

function initReveal() {
  const handled = new Set<Element>();

  document.querySelectorAll('[data-reveal-stagger]').forEach((group) => {
    const items = [...group.children];
    group.querySelectorAll('[data-reveal]').forEach((el) => handled.add(el));
    inView(group, () => reveal(items, true), { amount: 0.1 });
  });

  document.querySelectorAll('[data-reveal]').forEach((el) => {
    if (handled.has(el)) return;
    inView(el, () => reveal([el], false), { amount: 0.15 });
  });

  root.classList.add('reveal-ready');
}

/** Parallax and progress share one passive scroll listener, at most one update per frame. */
function initScroll() {
  const wide = matchMedia('(min-width: 56.25rem) and (pointer: fine)');
  const parallax = [...document.querySelectorAll<HTMLElement>('[data-parallax]')];
  const progress = [...document.querySelectorAll<HTMLElement>('[data-progress]')];
  if (!parallax.length && !progress.length) return;

  let ticking = false;
  const update = () => {
    ticking = false;
    const vh = innerHeight;
    if (wide.matches) {
      for (const el of parallax) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) continue;
        const offset = (r.top + r.height / 2 - vh / 2) * Number(el.dataset.parallax || 0);
        el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
      }
    }
    for (const el of progress) {
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (vh * 0.6 - r.top) / r.height));
      el.style.setProperty('--progress', p.toFixed(3));
    }
  };
  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  wide.addEventListener('change', () => {
    if (!wide.matches) parallax.forEach((el) => (el.style.transform = ''));
    onScroll();
  });
  update();
}

if (reduce || !('IntersectionObserver' in window)) {
  root.classList.add('reveal-off');
} else {
  initReveal();
  initScroll();
}
