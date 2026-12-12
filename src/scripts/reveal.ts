/**
 * Scroll reveal (Motion One). Mark elements in markup:
 *   data-reveal          fades and rises when it enters the viewport
 *   data-reveal-stagger  its [data-reveal] items (or, if none, its children) reveal one after another
 *
 * Content is only hidden when JS runs and motion is allowed (see global.css). With reduced motion,
 * no JS, or a script failure, everything is simply visible.
 */
import { animate } from 'motion/mini';
import { inView, stagger } from 'motion';

const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = [0.19, 0.8, 0.22, 1] as const;

function reveal(targets: Element[], staggered: boolean) {
  animate(
    targets,
    { opacity: [0, 1], transform: ['translate3d(0, 1rem, 0)', 'translate3d(0, 0, 0)'] },
    { duration: 0.8, ease: EASE, delay: staggered ? stagger(0.08) : 0 },
  );
}

function init() {
  if (reduce || !('IntersectionObserver' in window)) {
    root.classList.add('reveal-off');
    return;
  }

  const handled = new Set<Element>();

  document.querySelectorAll('[data-reveal-stagger]').forEach((group) => {
    const marked = [...group.querySelectorAll('[data-reveal]')];
    const items = marked.length ? marked : [...group.children];
    items.forEach((el) => handled.add(el));
    inView(group, () => reveal(items, true), { amount: 0.1 });
  });

  document.querySelectorAll('[data-reveal]').forEach((el) => {
    if (handled.has(el)) return;
    inView(el, () => reveal([el], false), { amount: 0.15 });
  });

  root.classList.add('reveal-ready');
}

init();
