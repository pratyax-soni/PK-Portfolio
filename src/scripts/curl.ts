/**
 * Site-wide flow field: fine lines carried by curl noise (the curl of a smooth noise field, so the flow swirls and
 * never bunches up), curling around the mouse. It answers the visitor (founder-requested, Dec 2026): scrolling makes the
 * lines stream past, a click or tap sends a ring through them, and they part behind PK Buddy ('pkb:wake'). Plain 2D canvas, no WebGL.
 *
 * Every canvas[data-flowfield] gets its own field: one fixed behind the whole page (BaseLayout), and one in each dark zone
 * that paints its own background (home lower half, footer). Loaded after the page has finished loading, when the
 * browser is idle, so it never delays the first screen. Each runs only while on screen and the tab is visible, at
 * 30 fps on phones with fewer lines. With reduced motion or the header Motion switch off it draws one still picture
 * of the flow instead. Colours follow the theme of the zone the canvas is in.
 */
const pointer = { x: -1e4, y: -1e4 };
addEventListener(
  'pointermove',
  (e) => {
    if (e.pointerType !== 'mouse') return;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  },
  { passive: true },
);
document.documentElement.addEventListener('pointerleave', () => {
  pointer.x = pointer.y = -1e4;
});

// Scroll speed, rings from clicks, and PK Buddy's wake. Read by every field; each fades by itself.
let warp = 0;
let lastScroll = scrollY;
addEventListener(
  'scroll',
  () => {
    warp = Math.max(-11, Math.min(11, warp * 0.7 - (scrollY - lastScroll) * 0.09));
    lastScroll = scrollY;
  },
  { passive: true },
);
let rings: { x: number; y: number; at: number }[] = [];
addEventListener(
  'pointerdown',
  (e) => {
    rings = [...rings.slice(-2), { x: e.clientX, y: e.clientY, at: performance.now() }];
  },
  { passive: true },
);
const wake = { x: 0, y: 0, vx: 0, vy: 0, at: -1e4 };
addEventListener('pkb:wake', (e) => {
  [wake.x, wake.y, wake.vx, wake.vy] = (e as CustomEvent<number[]>).detail;
  wake.at = performance.now();
});

document.querySelectorAll<HTMLCanvasElement>('canvas[data-flowfield]').forEach((c) => {
  if (!c.dataset.flowOn) {
    c.dataset.flowOn = '1';
    start(c);
  }
});

function start(canvas: HTMLCanvasElement) {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const small = matchMedia('(max-width: 40rem)').matches;
  const N = small ? 220 : 620;
  const STEP_MS = small ? 1000 / 30 : 0;

  const px = new Float32Array(N);
  const py = new Float32Array(N);
  const age = new Float32Array(N);
  const max = new Float32Array(N);
  let w = 0, h = 0, dpr = 1, t = Math.random() * 100;
  let visible = false, raf = 0, last = 0;
  let accent = '53,80,204', ink = '11,13,16';

  const still = () => reduce.matches || root.dataset.motion === 'off';

  function colours() {
    const cs = getComputedStyle(canvas);
    const rgb = (v: string, d: string) => {
      const m = v.trim().match(/^#([\da-f]{6})$/i);
      return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).join(',') : d;
    };
    accent = rgb(cs.getPropertyValue('--accent'), accent);
    ink = rgb(cs.getPropertyValue('--ink'), ink);
  }

  // Smooth potential ψ(x, y, t): three rotated octaves of sine products. Its curl (∂ψ/∂y, −∂ψ/∂x) is the flow.
  const S = 1 / 260;
  function psi(x: number, y: number) {
    x *= S;
    y *= S;
    return (
      Math.sin(x * 1.0 + t * 0.11) * Math.cos(y * 1.2 - t * 0.09) +
      0.55 * Math.sin((x * 0.8 + y * 1.7) * 1.9 + t * 0.17) * Math.cos((y * 0.6 - x * 1.3) * 1.7 - t * 0.13) +
      0.3 * Math.sin((x * 1.9 - y * 0.7) * 3.3 - t * 0.21) * Math.sin((x * 0.5 + y * 1.4) * 3.1 + t * 0.19)
    );
  }

  function spawn(i: number) {
    px[i] = Math.random() * w;
    py[i] = Math.random() * h;
    age[i] = 0;
    max[i] = 80 + Math.random() * 160;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    w = Math.max(1, r.width);
    h = Math.max(1, r.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let i = 0; i < N; i++) spawn(i), (age[i] = Math.random() * max[i]);
    if (still()) picture();
  }

  /** One step: move every line along the flow and draw the new piece of each trail. */
  function step(fade: number) {
    const c = ctx!;
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = `rgba(0,0,0,${fade})`;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    c.lineWidth = 1;
    const box = canvas.getBoundingClientRect();
    const mx = pointer.x - box.left;
    const my = pointer.y - box.top;

    const now = performance.now();
    warp *= 0.94;
    const pull = still() ? 0 : warp;
    const waves = still() ? [] : rings.filter((g) => now - g.at < 700).map((g) => {
      const k = (now - g.at) / 700;
      return { x: g.x - box.left, y: g.y - box.top, r: 30 + 430 * (1 - (1 - k) ** 2), k: (1 - k) * 9 };
    });
    const drag = !still() && now - wake.at < 120;
    const wx = wake.x - box.left;
    const wy = wake.y - box.top;

    const e = 1.5;
    const speed = 1.6;
    for (let pass = 0; pass < 2; pass++) {
      c.beginPath();
      // Faint enough that text on top keeps its contrast (4.5:1 worst case, checked by hand).
      c.strokeStyle = pass ? `rgba(${ink},0.1)` : `rgba(${accent},0.22)`;
      for (let i = pass; i < N; i += 2) {
        const x = px[i], y = py[i];
        let vx = (psi(x, y + e) - psi(x, y - e)) / (2 * e);
        let vy = -(psi(x + e, y) - psi(x - e, y)) / (2 * e);
        const len = Math.hypot(vx, vy) || 1;
        vx = (vx / len) * speed;
        vy = (vy / len) * speed;
        // The mouse: a gentle whirl around it.
        const dx = x - mx, dy = y - my, d2 = dx * dx + dy * dy;
        if (d2 < 32000) {
          const k = (1 - d2 / 32000) * 3.2;
          vx += (-dy / Math.sqrt(d2 + 1)) * k;
          vy += (dx / Math.sqrt(d2 + 1)) * k;
        }
        vy += pull * (0.55 + (i % 7) / 8); // nearer lines pass faster
        for (const g of waves) {
          const gx = x - g.x, gy = y - g.y, d = Math.hypot(gx, gy) || 1, off = Math.abs(d - g.r);
          if (off < 60) {
            vx += (gx / d) * g.k * (1 - off / 60);
            vy += (gy / d) * g.k * (1 - off / 60);
          }
        }
        if (drag) {
          const gx = x - wx, gy = y - wy, d = Math.hypot(gx, gy) || 1;
          if (d < 150) {
            const k = 1 - d / 150;
            vx += ((gx / d) * 5 - wake.vx / 260) * k;
            vy += ((gy / d) * 5 - wake.vy / 260) * k;
          }
        }
        const nx = x + vx, ny = y + vy;
        age[i]++;
        if (age[i] > max[i] || nx < -5 || ny < -5 || nx > w + 5 || ny > h + 5) {
          spawn(i);
          continue;
        }
        c.moveTo(x, y);
        c.lineTo(nx, ny);
        px[i] = nx;
        py[i] = ny;
      }
      c.stroke();
    }
    t += 0.016;
  }

  /** The still version: the same flow, drawn as one finished picture. */
  function picture() {
    ctx!.clearRect(0, 0, w, h);
    for (let k = 0; k < 140; k++) step(0.012);
  }

  function frame(now: number) {
    raf = 0;
    if (!visible || still() || document.hidden) return;
    raf = requestAnimationFrame(frame);
    if (STEP_MS && now - last < STEP_MS) return;
    last = now;
    step(0.06);
  }
  const run = () => {
    if (!raf && visible && !still() && !document.hidden) raf = requestAnimationFrame(frame);
  };

  colours();
  resize();
  new ResizeObserver(() => {
    if (Math.abs(canvas.getBoundingClientRect().width - w) > 1) resize();
  }).observe(canvas);
  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    run();
  }).observe(canvas);
  document.addEventListener('visibilitychange', run);
  new MutationObserver(() => {
    colours();
    if (still()) picture();
    else run();
  }).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-motion'] });
  canvas.classList.add('on');
}

export {};
