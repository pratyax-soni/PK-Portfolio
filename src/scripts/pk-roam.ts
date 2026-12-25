/**
 * Where PK Buddy may go on the screen (chat-buddy.ts decides why, pk-flight.ts moves him). A spot is a free place in the part
 * of the page on screen now: standing on top of a card, floating in an empty area, or leaning in from the left or right
 * edge. He never lands on a button, a field or a text link (a big card that is one link is fine: clicks go through him), hardly covers any text, and keeps away from the mouse.
 */
export interface Spot {
  x: number;
  y: number;
  kind: 'perch' | 'float' | 'edge';
  /** Degrees he leans while he stays there. */
  lean: number;
  /** He stands on a big clickable card: clicks must go through him to the card. */
  through?: boolean;
}
interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const CLICKABLE = 'a, button, input, textarea, select, label, summary, iframe, [role="button"], [tabindex="0"]';
const TEXT = 'h1, h2, h3, h4, p, li, dt, dd, figcaption, blockquote, th, td, legend';
const CARDS = 'main :is(article, figure, li, fieldset, form, .card, .panel, .glass, .glass-strong, .glass-float)';

const random = (from: number, to: number) => from + Math.random() * (to - from);
interface Ask {
  mouse?: { x: number; y: number } | null;
  /** Not close to this place again. */
  last?: { x: number; y: number } | null;
  /** As close as possible to this part of the page. */
  near?: Box | null;
  /** Only answer whether this place is free. */
  only?: Spot;
}
export const gap = (a: Box, b: Box) =>
  Math.hypot(Math.max(0, a.left - b.right, b.left - a.right), Math.max(0, a.top - b.bottom, b.top - a.bottom));
const cross = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

export function findSpot(w: number, h: number, { mouse, last, near, only }: Ask = {}): Spot | null {
  const vw = document.documentElement.clientWidth;
  const vh = innerHeight;
  const phone = vw < 640;
  const top = (document.querySelector('[data-header]')?.getBoundingClientRect().bottom ?? 64) + 6;
  const bottom = vh - (document.documentElement.hasAttribute('data-mobile-bar') && vw < 1024 ? 84 : 12);
  const onScreen = (r: Box) => r.bottom > top && r.top < bottom && r.right > 0 && r.left < vw && r.right > r.left;

  const boxes = (selector: string, tight = false) => {
    const found: Box[] = [];
    const range = document.createRange();
    for (const el of document.querySelectorAll(selector)) {
      if (el.closest('[data-chat]')) continue;
      let r: DOMRect = el.getBoundingClientRect();
      if (!onScreen(r)) continue;
      if (tight) {
        if (el.querySelector(`${TEXT}, div, ul, svg`)) continue; // a container (a card in a list), not words
        range.selectNodeContents(el); // the words, not the full-width block
        r = range.getBoundingClientRect();
      }
      found.push(r);
    }
    return found;
  };
  const big = (r: Box) => (r.right - r.left) * (r.bottom - r.top) > w * h * 2.5;
  const clickable = boxes(CLICKABLE).filter((r) => !big(r));
  const text = boxes(TEXT, true);

  const scene = document.querySelector('[data-scene]')?.getBoundingClientRect();

  const free = (s: Spot) => {
    // His drawn shape, without the empty corners of the picture.
    const me = {
      left: Math.max(0, s.x + w * 0.13),
      right: Math.min(vw, s.x + w * 0.87),
      top: s.y + h * 0.08,
      bottom: s.y + h,
    };
    if (me.top < top || me.bottom > bottom + 1) return false;
    if (mouse && Math.hypot(mouse.x - (s.x + w / 2), mouse.y - (s.y + h / 2)) < (near ? 105 : 170)) return false;
    if (last && Math.hypot(last.x - s.x, last.y - s.y) < (phone ? 110 : 240)) return false;
    if (!near && !only && scene && cross(me, scene) > w * h * 0.25) return false; // the home page's 3D scene stays clear
    const roomy = { left: me.left - 6, right: me.right + 6, top: me.top - 6, bottom: me.bottom - 2 };
    if (clickable.some((r) => cross(roomy, r) > 0)) return false;
    const covered = text.reduce((sum, r) => sum + cross(me, r), 0) / ((me.right - me.left) * (me.bottom - me.top));
    if (covered > (phone ? 0.1 : 0.07)) return false;
    // Whole-card links and other layers the lists above can miss.
    s.through = false;
    for (const px of [0.1, 0.5, 0.9])
      for (const py of [0.15, 0.55, 0.92]) {
        const hit = document.elementFromPoint(me.left + (me.right - me.left) * px, me.top + (me.bottom - me.top) * py);
        const link = hit?.closest(CLICKABLE);
        if (!link) continue;
        if (!link.matches('a') || !big(link.getBoundingClientRect())) return false;
        s.through = true;
      }
    return true;
  };

  if (only) return free(only) ? only : null;

  const perches: Spot[] = [];
  for (const r of boxes(CARDS)) {
    const y = r.top - h + 2;
    if (r.right - r.left < w * 1.4 || y < top - h * 0.08 || r.top > bottom) continue;
    for (let i = 0; i < 3; i++) perches.push({ x: random(r.left, r.right - w), y, kind: 'perch', lean: 0 });
  }
  const floats: Spot[] = Array.from({ length: 60 }, () => ({
    x: random(8, vw - w - 8),
    y: random(top, bottom - h),
    kind: 'float',
    lean: 0,
  }));
  const edges: Spot[] = Array.from({ length: 16 }, (_, i) => ({
    x: i % 2 ? vw - w * 0.62 : -w * 0.38,
    y: random(top, bottom - h),
    kind: 'edge',
    lean: i % 2 ? -13 : 13,
  }));

  if (near) {
    // Around the thing itself first, then anywhere, closest first.
    const around: Spot[] = Array.from({ length: 70 }, () => ({
      x: random(Math.max(4, near.left - w * 1.7), Math.min(vw - w - 4, near.right + w * 0.7)),
      y: random(Math.max(top, near.top - h * 1.25), Math.min(bottom - h, near.bottom + h * 0.25)),
      kind: 'float',
      lean: 0,
    }));
    // Beside something big (the home page's 3D scene), not in front of it, when there is room.
    const wide = (near.right - near.left) * (near.bottom - near.top) > w * h * 8;
    const far = (s: Spot) =>
      (wide && cross({ left: s.x, right: s.x + w, top: s.y, bottom: s.y + h }, near) > w * h * 0.3 ? 1000 : 0) + gap({ left: s.x, right: s.x + w, top: s.y, bottom: s.y + h }, near) + Math.random() * 40;
    return (
      [...around, ...perches, ...floats, ...edges]
        .map((s) => ({ s, d: far(s) }))
        .sort((a, b) => a.d - b.d)
        .find(({ s }) => free(s))?.s ?? null
    );
  }

  // One kind at random first, so the places vary, then whatever has room.
  const kinds = [perches, floats, edges].map((list) => ({ list, order: Math.random() })).sort((a, b) => a.order - b.order);
  for (const { list } of kinds) {
    const spot = list.sort(() => Math.random() - 0.5).find(free);
    if (spot) return spot;
  }
  return null;
}
