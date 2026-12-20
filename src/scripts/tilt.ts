/**
 * Pointer tilt: an element marked [data-tilt] leans a few degrees toward the mouse, like a card held in the hand.
 * [data-tilt="6"] sets the most it leans, in degrees (default 5). Each child [data-spot] light follows the pointer.
 *
 * Uses the CSS `rotate` property (axis + angle), not `transform`, so it adds to whatever the reveal or entrance
 * animation is doing instead of fighting it. The parent supplies `perspective`. The light moves by transform only.
 *
 * Mouse and trackpad only (no tilt on touch, where there is nothing to follow). Off with reduced motion or the
 * header Motion switch. At most one update per frame.
 */
const fine = matchMedia('(hover: hover) and (pointer: fine)');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const off = () => reduce.matches || !fine.matches || document.documentElement.dataset.motion === 'off';

function bind(el: HTMLElement) {
  if (el.dataset.tiltBound) return;
  el.dataset.tiltBound = '1';
  const max = Number(el.dataset.tilt) || 5;
  const spots = [...el.querySelectorAll<HTMLElement>('[data-spot]')];
  let frame = 0;
  let x = 0;
  let y = 0;

  const paint = () => {
    frame = 0;
    const r = el.getBoundingClientRect();
    // -1 … 1 from the centre.
    const nx = Math.max(-1, Math.min(1, ((x - r.left) / r.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((y - r.top) / r.height) * 2 - 1));
    const angle = Math.hypot(nx, ny) * max;
    // Lean toward the pointer: axis is perpendicular to its direction.
    el.style.rotate = angle ? `${(-ny).toFixed(3)} ${nx.toFixed(3)} 0 ${angle.toFixed(2)}deg` : '';
    const at = `translate(${(x - r.left).toFixed(0)}px, ${(y - r.top).toFixed(0)}px)`;
    for (const s of spots) s.style.transform = at;
  };

  el.addEventListener('pointerenter', () => {
    if (!off()) el.classList.add('is-tilting');
  });
  el.addEventListener('pointermove', (e) => {
    if (off() || e.pointerType !== 'mouse') return;
    x = e.clientX;
    y = e.clientY;
    if (!frame) frame = requestAnimationFrame(paint);
  });
  el.addEventListener('pointerleave', () => {
    cancelAnimationFrame(frame);
    frame = 0;
    el.classList.remove('is-tilting');
    el.style.rotate = '';
  });
}

function init() {
  document.querySelectorAll<HTMLElement>('[data-tilt]').forEach(bind);
}

init();
document.addEventListener('astro:page-load', init);
