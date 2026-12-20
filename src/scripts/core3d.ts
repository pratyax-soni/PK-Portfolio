/**
 * The 3D panel in AiShowcase.astro, projected by hand onto a 2D canvas. No WebGL and no library (Three.js alone would
 * be ~150 KB gzip). Three views, picked with the buttons under it, each its own scene (they cross-fade):
 *   AI core   a shaded icosahedron, a wireframe shell, a tilted orbit ring and a cloud of points;
 *   Data      a live 3D bar chart on a floor grid, with data points dropping into the bars;
 *   Private   a padlock inside a wire shield with a scan line; the point cloud stays outside the shield.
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
  const GREEN: Rgb = [16, 150, 110];
  let mode: Mode = 'neural';
  let prev: Mode | null = null;
  let mix = 1; // 0 → 1 while one view fades into the next
  let dark = false;
  let accent: Rgb = [53, 80, 204];
  type Pal = { core: Rgb; wire: Rgb; ring: Rgb; dots: Rgb };
  const palFor = (m: Mode): Pal =>
    m === 'neural'
      ? { core: accent, wire: ORANGE, ring: TEAL, dots: accent }
      : m === 'data'
        ? { core: accent, wire: accent, ring: TEAL, dots: ORANGE }
        : { core: GREEN, wire: TEAL, ring: GREEN, dots: accent };
  function readColours() {
    const cs = getComputedStyle(panel);
    accent = parse(cs.getPropertyValue('--accent'), [53, 80, 204]);
    dark = root.dataset.theme === 'dark' || !!panel.closest('.zone-dark');
  }

  // ── State ──
  let w = 0, h = 0, dpr = 1;
  let rx = 0.35, ry = 0, tx = 0, ty = 0, clock = 0;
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

  // Shared per frame: camera, projection and the view's rotation (plus a uniform size, used by the cross-fade).
  const cam = 6.4;
  let cx = 0, cy = 0, scale = 1, size3 = 1;
  const tf = (v: V3, tilt = 0): V3 => rotX(rotY([v[0] * size3, v[1] * size3, v[2] * size3], ry), rx + tilt);
  const proj = (v: V3) => {
    const k = scale / (cam - v[2]);
    return [cx + v[0] * k, cy - v[1] * k, k] as const;
  };
  const shadeOf = (base: Rgb, n: V3): Rgb => {
    const lit = 0.42 + 0.58 * Math.max(0, n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
    return [base[0] * lit + 40 * lit * lit, base[1] * lit + 40 * lit * lit, base[2] * lit + 40 * lit * lit];
  };
  const lerp = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // Boxes, already turned, as faces facing the camera; drawn far to near.
  type Face = { p: V3[]; n: V3; z: number; c: Rgb };
  const CUBE_F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
  function box(c: V3, d: V3, colour: Rgb, out: Face[], tilt = 0) {
    const corners: V3[] = [];
    for (let i = 0; i < 8; i++)
      corners.push(tf([c[0] + (i & 4 ? d[0] : -d[0]) / 2, c[1] + (i & 2 ? d[1] : -d[1]) / 2, c[2] + (i & 1 ? d[2] : -d[2]) / 2], tilt));
    const mid = tf(c, tilt);
    for (const f of CUBE_F) {
      const p = f.map((i) => corners[i]);
      const u: V3 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
      const v: V3 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
      let n = norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
      const fc: V3 = [(p[0][0] + p[2][0]) / 2, (p[0][1] + p[2][1]) / 2, (p[0][2] + p[2][2]) / 2];
      if (n[0] * (fc[0] - mid[0]) + n[1] * (fc[1] - mid[1]) + n[2] * (fc[2] - mid[2]) < 0) n = [-n[0], -n[1], -n[2]];
      // Seen from the camera at (0, 0, cam)?
      if (n[0] * -fc[0] + n[1] * -fc[1] + n[2] * (cam - fc[2]) <= 0) continue;
      out.push({ p, n, z: fc[2], c: colour });
    }
  }
  function paint(faces: Face[]) {
    faces.sort((a, b) => a.z - b.z);
    for (const f of faces) {
      const col = rgba(shadeOf(f.c, f.n), 1);
      ctx!.beginPath();
      f.p.forEach((q, i) => {
        const [x, y] = proj(q);
        if (i) ctx!.lineTo(x, y);
        else ctx!.moveTo(x, y);
      });
      ctx!.closePath();
      ctx!.fillStyle = col;
      ctx!.fill();
      ctx!.strokeStyle = col;
      ctx!.lineWidth = 0.6;
      ctx!.stroke();
    }
  }
  // A 3D polyline, split into its far and near halves (z < 0 is behind the middle).
  function line3(pts: V3[], colour: Rgb, alphaFar: number, alphaNear: number, width: number, closed = false) {
    for (const front of [false, true]) {
      if (!(front ? alphaNear : alphaFar)) continue;
      ctx!.beginPath();
      const n = closed ? pts.length : pts.length - 1;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[2] + b[2] >= 0) !== front) continue;
        const pa = proj(a), pb = proj(b);
        ctx!.moveTo(pa[0], pa[1]);
        ctx!.lineTo(pb[0], pb[1]);
      }
      ctx!.strokeStyle = rgba(colour, front ? alphaNear : alphaFar);
      ctx!.lineWidth = width;
      ctx!.stroke();
    }
  }
  function dots(pts: V3[], colour: Rgb, alpha: number, front: boolean | null) {
    ctx!.fillStyle = rgba(colour, alpha);
    for (const p of pts) {
      if (front !== null && (p[2] >= 0) !== front) continue;
      const [x, y, k] = proj(p);
      const s = Math.max(0.8, k * 0.022);
      ctx!.fillRect(x - s / 2, y - s / 2, s, s);
    }
  }

  // ── AI core ──
  function sceneNeural(pal: Pal) {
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
    const pts = points.map((p) => tf(p));
    dots(pts, pal.dots, dark ? 0.8 : 0.6, false);
    drawRing(false);

    const sv = shell.verts.map((v) => tf(v));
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
    const iv = inner.verts.map((v) => tf(v));
    const ip = iv.map(proj);
    for (const [a, b, c] of inner.faces) {
      const A = iv[a], B = iv[b], C = iv[c];
      const u: V3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
      const v: V3 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      let n = norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
      if (n[0] * (A[0] + B[0] + C[0]) + n[1] * (A[1] + B[1] + C[1]) + n[2] * (A[2] + B[2] + C[2]) < 0) n = [-n[0], -n[1], -n[2]];
      if (n[2] <= 0) continue;
      const col = rgba(shadeOf(pal.core, n), 1);
      ctx!.beginPath();
      ctx!.moveTo(ip[a][0], ip[a][1]);
      ctx!.lineTo(ip[b][0], ip[b][1]);
      ctx!.lineTo(ip[c][0], ip[c][1]);
      ctx!.closePath();
      ctx!.fillStyle = col;
      ctx!.fill();
      ctx!.strokeStyle = col;
      ctx!.lineWidth = 0.6;
      ctx!.stroke();
    }

    drawRing(true);
    dots(pts, pal.dots, dark ? 0.8 : 0.6, true);
  }

  // ── Data: a 4×4 bar chart whose bars rise and fall, fed by points dropping from above ──
  const G = 4, BW = 0.44, GAP = 0.18, FLOOR = -0.82;
  const SPAN = G * BW + (G - 1) * GAP;
  const at = (i: number) => -SPAN / 2 + BW / 2 + i * (BW + GAP);
  const barH = (i: number, j: number) => 0.3 + 1.35 * (0.5 + 0.5 * Math.sin(clock * 1.6 + i * 0.95 + j * 0.7 + i * j * 0.35));
  const drops = Array.from({ length: 32 }, () => ({ i: Math.floor(rand() * G), j: Math.floor(rand() * G), ph: rand() }));
  function sceneData(pal: Pal) {
    const tilt = 0.22;
    // Floor grid.
    const grid: V3[][] = [];
    const g = SPAN / 2 + 0.45;
    for (let k = 0; k <= 6; k++) {
      const q = -g + (k / 6) * g * 2;
      grid.push([tf([q, FLOOR, -g], tilt), tf([q, FLOOR, g], tilt)], [tf([-g, FLOOR, q], tilt), tf([g, FLOOR, q], tilt)]);
    }
    ctx!.beginPath();
    for (const [a, b] of grid) {
      const pa = proj(a), pb = proj(b);
      ctx!.moveTo(pa[0], pa[1]);
      ctx!.lineTo(pb[0], pb[1]);
    }
    ctx!.strokeStyle = rgba(pal.wire, dark ? 0.3 : 0.32);
    ctx!.lineWidth = 0.8;
    ctx!.stroke();

    const faces: Face[] = [];
    for (let i = 0; i < G; i++)
      for (let j = 0; j < G; j++) {
        const hgt = barH(i, j);
        box([at(i), FLOOR + hgt / 2, at(j)], [BW, hgt, BW], lerp(pal.core, pal.ring, Math.min(1, (hgt - 0.3) / 1.35)), faces, tilt);
      }
    paint(faces);

    // Points falling into the bars, fading as they land.
    for (const d of drops) {
      const t = (clock * 0.7 + d.ph) % 1;
      const top = FLOOR + barH(d.i, d.j);
      const y = top + (1 - t) * 2.4;
      const p = tf([at(d.i), y, at(d.j)], tilt);
      const [x, py, k] = proj(p);
      const s = Math.max(1.2, k * 0.035);
      ctx!.fillStyle = rgba(pal.dots, Math.min(1, (1 - t) * 3) * (dark ? 0.9 : 0.75));
      ctx!.fillRect(x - s / 2, py - s / 2, s, s);
    }
  }

  // ── Private: a padlock inside a shield; the outside points never get in ──
  const LAT = [-1.05, -0.52, 0, 0.52, 1.05];
  const R_SHIELD = 1.95;
  const circle = (y: number, r: number, n = 48): V3[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    });
  const lk = (v: V3): V3 => [v[0] * 1.3, v[1] * 1.3 + 0.1, v[2] * 1.3]; // the padlock's size and height
  function sceneLocal(pal: Pal) {
    // Shield: latitude and longitude lines, plus a bright scan line sweeping up and down.
    const shieldLines: V3[][] = LAT.map((phi) => circle(R_SHIELD * Math.sin(phi), R_SHIELD * Math.cos(phi)));
    for (let m = 0; m < 8; m++) {
      const a = (m / 8) * Math.PI + clock * 0.2;
      shieldLines.push(
        Array.from({ length: 48 }, (_, i) => {
          const t = (i / 48) * Math.PI * 2;
          return [Math.cos(a) * Math.cos(t) * R_SHIELD, Math.sin(t) * R_SHIELD, Math.sin(a) * Math.cos(t) * R_SHIELD] as V3;
        }),
      );
    }
    const turned = shieldLines.map((l) => l.map((p) => tf(p)));
    const scanPhi = Math.sin(clock * 1.3) * 1.15;
    const scan = circle(R_SHIELD * Math.sin(scanPhi), R_SHIELD * Math.cos(scanPhi)).map((p) => tf(p));
    const outside = points.map((p) => tf(rotY([p[0] * 1.12, p[1] * 1.12, p[2] * 1.12], clock * 0.25)));

    dots(outside, pal.dots, dark ? 0.7 : 0.5, false);
    for (const l of turned) line3(l, pal.wire, dark ? 0.14 : 0.18, 0, 0.8, true);
    line3(scan, pal.wire, 0.25, 0, 1.6, true);

    // Padlock: the shackle (a thick 3D arc) behind the body.
    const shackle: V3[] = [[-0.42, 0.16, 0]];
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI - (i / 16) * Math.PI;
      shackle.push([Math.cos(a) * 0.42, 0.5 + Math.sin(a) * 0.42, 0]);
    }
    shackle.push([0.42, 0.16, 0]);
    const sh = shackle.map((p) => tf(lk(p))).map(proj);
    const kMid = proj(tf(lk([0, 0.5, 0])))[2];
    ctx!.lineCap = 'round';
    ctx!.lineJoin = 'round';
    for (const [wd, col] of [
      [0.16, shadeOf([150, 156, 168], [0, 0, 1])],
      [0.06, [235, 238, 245] as Rgb],
    ] as const) {
      ctx!.beginPath();
      sh.forEach(([x, y], i) => (i ? ctx!.lineTo(x, y) : ctx!.moveTo(x, y)));
      ctx!.strokeStyle = rgba(col, wd < 0.1 ? 0.55 : 1);
      ctx!.lineWidth = kMid * wd;
      ctx!.stroke();
    }
    ctx!.lineCap = 'butt';
    ctx!.lineJoin = 'miter';

    const faces: Face[] = [];
    box(lk([0, -0.36, 0]), lk([1.3, 1.0, 0.55]), pal.core, faces);
    paint(faces);

    // Keyhole, on the front face when it faces the camera.
    const fn = rotX(rotY([0, 0, 1], ry), rx);
    const fc = tf(lk([0, -0.36, 0.276]));
    if (fn[0] * -fc[0] + fn[1] * -fc[1] + fn[2] * (cam - fc[2]) > 0) {
      ctx!.fillStyle = 'rgba(11,13,16,0.72)';
      ctx!.beginPath();
      const hole = Array.from({ length: 20 }, (_, i) => {
        const a = (i / 20) * Math.PI * 2;
        return proj(tf(lk([Math.cos(a) * 0.1, -0.24 + Math.sin(a) * 0.1, 0.277])));
      });
      hole.forEach(([x, y], i) => (i ? ctx!.lineTo(x, y) : ctx!.moveTo(x, y)));
      ctx!.closePath();
      ctx!.fill();
      ctx!.beginPath();
      for (const [i, q] of ([[-0.045, -0.28], [0.045, -0.28], [0.07, -0.56], [-0.07, -0.56]] as const).entries()) {
        const [x, y] = proj(tf(lk([q[0], q[1], 0.277])));
        if (i) ctx!.lineTo(x, y);
        else ctx!.moveTo(x, y);
      }
      ctx!.closePath();
      ctx!.fill();
    }

    for (const l of turned) line3(l, pal.wire, 0, dark ? 0.32 : 0.4, 0.8, true);
    line3(scan, pal.wire, 0, 0.85, 1.8, true);
    dots(outside, pal.dots, dark ? 0.8 : 0.6, true);
  }

  const scenes: Record<Mode, (p: Pal) => void> = { neural: sceneNeural, data: sceneData, local: sceneLocal };

  function draw() {
    if (!w || !h) return;
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx!.clearRect(0, 0, w, h);
    scale = Math.min(w, h) * 0.95;
    cx = w / 2;
    cy = h / 2;
    // Cross-fade: the old view shrinks away as the new one grows in.
    const e = 1 - Math.pow(1 - mix, 3);
    if (prev && mix < 1) {
      ctx!.globalAlpha = 1 - e;
      size3 = 1 - 0.25 * e;
      scenes[prev](palFor(prev));
    }
    ctx!.globalAlpha = e;
    size3 = 0.8 + 0.2 * e;
    scenes[mode](palFor(mode));
    ctx!.globalAlpha = 1;
    size3 = 1;
  }

  const moving = () => visible && !reduce.matches && root.dataset.motion !== 'off';
  function frame() {
    raf = 0;
    clock += 0.008;
    if (mix < 1) mix = Math.min(1, mix + 0.035);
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
    mix = 1;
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
      const next = (b.dataset.coreMode as Mode) || 'neural';
      if (next === mode) return;
      prev = mode;
      mode = next;
      mix = 0;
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
