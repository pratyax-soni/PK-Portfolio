/**
 * Scroll motion (Motion One + one scroll listener). Mark elements in markup:
 *   data-reveal          fades and rises when it enters the viewport
 *   data-reveal-stagger  its direct children reveal one after another (a [data-reveal] inside a group
 *                        moves with its group item)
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

/** 70 ms between items, squeezed so the last one starts within 0.45 s: a long list must not keep cascading. */
const gap = (n: number) => (n > 1 ? Math.min(0.07, 0.45 / (n - 1)) : 0);

function reveal(targets: Element[], staggered: boolean) {
  animate(
    targets,
    { opacity: [0, 1], transform: ['translate3d(0, 18px, 0)', 'translate3d(0, 0, 0)'] },
    { duration: 0.65, ease: EASE, delay: staggered ? stagger(gap(targets.length)) : 0 },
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

/**
 * Progress uses one passive scroll listener, at most one update per frame. No parallax or floating elements:
 * the Globe is the page's only scroll showpiece (CLAUDE.md → Motion).
 */
function initScroll() {
  const progress = [...document.querySelectorAll<HTMLElement>('[data-progress]')];
  if (!progress.length) return;

  let ticking = false;
  const update = () => {
    ticking = false;
    const vh = innerHeight;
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
  update();
}

if (reduce || !('IntersectionObserver' in window)) {
  root.classList.add('reveal-off');
} else {
  initReveal();
  initScroll();
}
