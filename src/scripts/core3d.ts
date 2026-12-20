/**
 * The 3D "AI core" in AiShowcase.astro: a shaded icosahedron, a wireframe shell, a tilted orbit ring and a cloud of
 * points, projected by hand onto a 2D canvas. No WebGL and no library (Three.js alone would be ~150 KB gzip).
 *
 * Loaded only when the panel comes near the screen. The loop runs only while the panel is on screen, motion is on
 * (html[data-motion] is not "off") and the visitor has not asked for reduced motion; otherwise one still frame is drawn
 * and pointer moves redraw it. Pixel ratio is capped at 2. Colours come from the theme's CSS variables.
 */
type V3 = [number, number, number];
type Mode = 'neural' | 'data' | 'local';

const canvas = document.querySelector<HTMLCanvasElement>('[data-core-canvas]');
if (canvas) start(canvas);

function start(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const panel = canvas.closest<HTMLElement>('[data-core]')!;
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // ── Geometry ──
  const t = (1 + Math.sqrt(5)) / 2;
  const baseV: V3[] = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ];
  const baseF: [number, number, number][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  const norm = (v: V3, r = 1): V3 => {
    const l = Math.hypot(v[0], v[1], v[2]);
    return [(v[0] / l) * r, (v[1] / l) * r, (v[2] / l) * r];
  };
  function ico(levels: number, r: number) {
    let verts = baseV.map((v) => norm(v));
    let faces = baseF.slice();
    for (let n = 0; n < levels; n++) {
      const cache = new Map<string, number>();
      const mid = (a: number, b: number) => {
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        let i = cache.get(key);
        if (i === undefined) {
          const p = verts[a], q = verts[b];
          i = verts.push(norm([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2])) - 1;
          cache.set(key, i);
        }
        return i;
      };
      faces = faces.flatMap(([a, b, c]) => {
        const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
        return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]] as [number, number, number][];
      });
    }
    return { verts: verts.map((v) => norm(v, r)), faces };
  }
  const inner = ico(1, 1.18);
  const shell = ico(2, 1.62);
  const edges: [number, number][] = [];
  {
    const seen = new Set<string>();
    for (const f of shell.faces)
      for (const [a, b] of [[f[0], f[1]], [f[1], f[2]], [f[2], f[0]]]) {
        const k = a < b ? `${a},${b}` : `${b},${a}`;
        if (!seen.has(k)) {
          seen.add(k);
          edges.push([a, b]);
        }
      }
  }
  const RING_N = 96;
  const ring: V3[] = Array.from({ length: RING_N }, (_, i) => {
    const a = (i / RING_N) * Math.PI * 2;
    return [Math.cos(a) * 2.15, Math.sin(a) * 2.15, 0];
  });
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const points: V3[] = Array.from({ length: 150 }, () => {
    const r = 1.9 + rand() * 1.35;
    const th = rand() * Math.PI * 2;
    const ph = Math.acos(2 * rand() - 1);
    return [r * Math.sin(ph) * Math.cos(th), r * Math.sin(ph) * Math.sin(th), r * Math.cos(ph)];
  });

  // ── Maths ──
  const rotX = (v: V3, a: number): V3 => {
    const c = Math.cos(a), s = Math.sin(a);
    return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
  };
  const rotY = (v: V3, a: number): V3 => {
    const c = Math.cos(a), s = Math.sin(a);
    return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
  };
  const rotZ = (v: V3, a: number): V3 => {
    const c = Math.cos(a), s = Math.sin(a);
    return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
  };

  // ── Colours (from the theme) ──
  type Rgb = [number, number, number];
  const parse = (css: string, fallback: Rgb): Rgb => {
    const m = css.trim().match(/^#([0-9a-f]{6})$/i);
    if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) as Rgb;
    const r = css.match(/\d+(\.\d+)?/g);
    return r && r.length >= 3 ? [+r[0], +r[1], +r[2]] : fallback;
  };
  const rgba = (c: Rgb, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const ORANGE: Rgb = [249, 115, 22];
  const TEAL: Rgb = [20, 184, 166];
  let mode: Mode = 'neural';
  let dark = false;
  let pal = { core: [53, 80, 204] as Rgb, wire: ORANGE, ring: TEAL, dots: [53, 80, 204] as Rgb };
  function readColours() {
    const cs = getComputedStyle(panel);
    const accent = parse(cs.getPropertyValue('--accent'), [53, 80, 204]);
    dark = root.dataset.theme === 'dark' || !!panel.closest('.zone-dark');
    if (mode === 'neural') pal = { core: accent, wire: ORANGE, ring: TEAL, dots: accent };
    else if (mode === 'data') pal = { core: TEAL, wire: accent, ring: ORANGE, dots: TEAL };
    else pal = { core: [16, 150, 110], wire: TEAL, ring: [16, 150, 110], dots: [16, 150, 110] };
  }

  // ── State ──
  let w = 0, h = 0, dpr = 1;
  let rx = 0.35, ry = 0, tx = 0, ty = 0, clock = 0, shellScale = 1, shellTarget = 1;
  let visible = false, raf = 0, dragging = false, px = 0, py = 0;
  const light: V3 = norm([-0.5, 0.7, 0.9]);

  function size() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = r.width;
    h = r.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  function draw() {
    if (!w || !h) return;
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx!.clearRect(0, 0, w, h);
    const cam = 6.4;
    const scale = Math.min(w, h) * 0.95;
    const cx = w / 2, cy = h / 2;
    const tf = (v: V3): V3 => rotX(rotY(v, ry), rx);
    const proj = (v: V3) => {
      const k = scale / (cam - v[2]);
      return [cx + v[0] * k, cy - v[1] * k, k] as const;
    };

    // Ring: tilted, spinning; the far half is drawn behind the core, the near half in front.
    const ringPts = ring.map((p) => tf(rotY(rotX(rotZ(p, clock * 0.5), Math.PI / 2.6), 0.35)));
    const drawRing = (front: boolean) => {
      ctx!.beginPath();
      for (let i = 0; i < RING_N; i++) {
        const a = ringPts[i], b = ringPts[(i + 1) % RING_N];
        if ((a[2] + b[2] >= 0) !== front) continue;
        const pa = proj(a), pb = proj(b);
        ctx!.moveTo(pa[0], pa[1]);
        ctx!.lineTo(pb[0], pb[1]);
      }
      ctx!.strokeStyle = rgba(pal.ring, front ? 0.75 : 0.3);
      ctx!.lineWidth = 1.6;
      ctx!.stroke();
    };

    // Points behind the core.
    const pts = points.map(tf);
    const drawPoints = (front: boolean) => {
      ctx!.fillStyle = rgba(pal.dots, dark ? 0.8 : 0.6);
      for (const p of pts) {
        if ((p[2] >= 0) !== front) continue;
        const [x, y, k] = proj(p);
        const s = Math.max(0.8, k * 0.022);
        ctx!.fillRect(x - s / 2, y - s / 2, s, s);
      }
    };

    drawPoints(false);
    drawRing(false);

    // Shell wireframe.
    shellScale += (shellTarget - shellScale) * 0.08;
    const sv = shell.verts.map((v) => tf([v[0] * shellScale, v[1] * shellScale, v[2] * shellScale]));
    const sp = sv.map(proj);
    ctx!.beginPath();
    for (const [a, b] of edges) {
      ctx!.moveTo(sp[a][0], sp[a][1]);
      ctx!.lineTo(sp[b][0], sp[b][1]);
    }
    ctx!.strokeStyle = rgba(pal.wire, dark ? 0.34 : 0.42);
    ctx!.lineWidth = 0.8;
    ctx!.stroke();

    // Inner solid: flat-shaded, back faces culled (it is convex, so no sorting is needed).
    const iv = inner.verts.map(tf);
    const ip = iv.map(proj);
    const base = pal.core;
    for (const [a, b, c] of inner.faces) {
      const A = iv[a], B = iv[b], C = iv[c];
      const u: V3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
      const v: V3 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      let n = norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
      // Point the normal outward (the shape is centred on the origin); draw only faces turned to the camera.
      if (n[0] * (A[0] + B[0] + C[0]) + n[1] * (A[1] + B[1] + C[1]) + n[2] * (A[2] + B[2] + C[2]) < 0) n = [-n[0], -n[1], -n[2]];
      if (n[2] <= 0) continue;
      const lit = 0.42 + 0.58 * Math.max(0, n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
      const shade: Rgb = [base[0] * lit + 40 * lit * lit, base[1] * lit + 40 * lit * lit, base[2] * lit + 40 * lit * lit];
      ctx!.beginPath();
      ctx!.moveTo(ip[a][0], ip[a][1]);
      ctx!.lineTo(ip[b][0], ip[b][1]);
      ctx!.lineTo(ip[c][0], ip[c][1]);
      ctx!.closePath();
      ctx!.fillStyle = rgba(shade, 1);
      ctx!.fill();
      ctx!.strokeStyle = rgba(shade, 1);
      ctx!.lineWidth = 0.6;
      ctx!.stroke();
    }

    drawRing(true);
    drawPoints(true);
  }

  const moving = () => visible && !reduce.matches && root.dataset.motion !== 'off';
  function frame() {
    raf = 0;
    clock += 0.008;
    ry += (tx + clock * 0.45 - ry) * 0.05;
    rx += (ty + 0.35 + Math.sin(clock) * 0.12 - rx) * 0.05;
    draw();
    if (moving()) raf = requestAnimationFrame(frame);
  }
  const play = () => {
    if (moving() && !raf) raf = requestAnimationFrame(frame);
  };
  const still = () => {
    // One frame, settled on the pointer target (used when motion is off).
    ry = tx + clock * 0.45;
    rx = ty + 0.35;
    shellScale = shellTarget;
    draw();
  };
  const refresh = () => (moving() ? play() : still());

  // ── Events ──
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    px = e.clientX;
    py = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointerup', () => (dragging = false));
  canvas.addEventListener('pointercancel', () => (dragging = false));
  canvas.addEventListener('pointermove', (e) => {
    if (dragging) {
      tx += (e.clientX - px) * 0.01;
      ty += (e.clientY - py) * 0.01;
      px = e.clientX;
      py = e.clientY;
    } else if (e.pointerType === 'mouse') {
      const r = canvas.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 1.1;
      ty = ((e.clientY - r.top) / r.height - 0.5) * 0.8;
    }
    if (!moving()) still();
  });

  panel.querySelectorAll<HTMLButtonElement>('[data-core-mode]').forEach((b) =>
    b.addEventListener('click', () => {
      mode = (b.dataset.coreMode as Mode) || 'neural';
      shellTarget = mode === 'data' ? 1.12 : mode === 'local' ? 0.95 : 1;
      panel.querySelectorAll('[data-core-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      readColours();
      refresh();
    }),
  );

  new ResizeObserver(() => {
    size();
    refresh();
  }).observe(canvas);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    refresh();
  }).observe(canvas);
  new MutationObserver(() => {
    readColours();
    refresh();
  }).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-motion'] });
  reduce.addEventListener('change', refresh);

  readColours();
  size();
  refresh();
}

export {};
