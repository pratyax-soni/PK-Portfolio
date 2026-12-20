/**
 * Pointer effects. Tilt: an element marked [data-tilt] leans a few degrees toward the mouse, like a card held in the hand.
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

/**
 * Magnetic buttons ([data-magnetic], two on the site at most): when the mouse comes near, the button leans toward it
 * (up to 10px) and springs back when it leaves. Uses the CSS `translate` property, so hover and press styles still work.
 */
const magnets = new Set<HTMLElement>();
let mFrame = 0;
let mx = 0;
let my = 0;

function pull() {
  mFrame = 0;
  for (const el of magnets) {
    const r = el.getBoundingClientRect();
    const dx = mx - (r.left + r.width / 2);
    const dy = my - (r.top + r.height / 2);
    const reach = Math.max(r.width, r.height) / 2 + 60;
    const d = Math.hypot(dx, dy);
    if (off() || d > reach) {
      if (el.style.translate) el.style.translate = '';
      el.classList.remove('is-pulled');
      continue;
    }
    const k = (1 - d / reach) * 0.35;
    const tx = Math.max(-10, Math.min(10, dx * k));
    const ty = Math.max(-8, Math.min(8, dy * k));
    el.classList.add('is-pulled');
    el.style.translate = `${tx.toFixed(1)}px ${ty.toFixed(1)}px`;
  }
}

function onMove(e: PointerEvent) {
  if (e.pointerType !== 'mouse') return;
  mx = e.clientX;
  my = e.clientY;
  if (!mFrame) mFrame = requestAnimationFrame(pull);
}

function init() {
  document.querySelectorAll<HTMLElement>('[data-tilt]').forEach(bind);
  magnets.clear();
  document.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((el) => magnets.add(el));
}
addEventListener('pointermove', onMove, { passive: true });

init();
document.addEventListener('astro:page-load', init);
