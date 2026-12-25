/**
 * The home page's first screen in 3D (founder-requested, Dec 2026). The product screenshots are solid slabs, and the real
 * parts of each screen (product cards, the bill, the menu) are separate layers that lift off it. Plain CSS 3D transforms:
 * no WebGL, no library. This script only turns the scene and moves the layers:
 *   mouse    the scene turns with it from anywhere on the first screen; parts near the mouse rise toward it;
 *   scroll   the parts fly apart and away, into the Globe section below (its tiles gather into a globe);
 *   click    a wave runs through the parts from the place that was clicked or tapped;
 *   PK Buddy while he scans the scene ('pkb:scan') it opens fully and shows its labels.
 *   building  while the visitor's sample app is being made ('pk:build') waves keep running through it, and it opens when done.
 * Springs, one update per frame, and only while something still moves. With reduced motion, the Motion switch off or no
 * script the scene stands still in the pose the CSS gives it.
 */
interface Part {
  el: HTMLElement;
  /** Height above the screen when fully open, in px. */
  z: number;
  /** Middle of the part on its screen, -0.5 to 0.5. */
  x: number;
  y: number;
  screen: HTMLElement;
  lift: number;
  speed: number;
}

const scene = document.querySelector<HTMLElement>('[data-scene]');
const world = scene?.querySelector<HTMLElement>('[data-world]');

if (scene && world) {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const off = () => reduce.matches || root.dataset.motion === 'off';
  const parts: Part[] = [...world.querySelectorAll<HTMLElement>('[data-z]')].map((el) => ({
    el,
    z: Number(el.dataset.z),
    x: Number(el.dataset.x),
    y: Number(el.dataset.y),
    screen: el.closest<HTMLElement>('.card')!,
    lift: 0,
    speed: 0,
  }));
  const slabs = [...world.querySelectorAll<HTMLElement>('[data-depth]')];

  // Phones: a flatter pose, so nothing slides off the narrow screen.
  const narrow = matchMedia('(max-width: 40rem)');
  const stacked = matchMedia('(max-width: 63.99rem)'); // the scene is below the text: it comes apart later
  const baseY = () => (narrow.matches ? -12 : -20);

  // value, speed, goal
  const turnX = { v: 14, s: 0, to: 14 };
  const turnY = { v: baseY(), s: 0, to: baseY() };
  const open = { v: 0, s: 0, to: 0.6 };
  const away = { v: 0, s: 0, to: 0 }; // how far the page has scrolled past the scene, 0 to 1
  let mouse: { x: number; y: number } | null = null;
  let wave: { x: number; y: number; at: number } | null = null;
  let scanned = 0; // open until this time
  let building = false;
  let visible = true;
  let raf = 0;
  let last = 0;

  const spring = (p: { v: number; s: number; to: number }, dt: number, k = 60, c = 13) => {
    p.s += ((p.to - p.v) * k - p.s * c) * dt;
    p.v += p.s * dt;
    return Math.abs(p.s) > 0.004 || Math.abs(p.to - p.v) > 0.002;
  };

  function frame(now: number) {
    raf = 0;
    if (off()) return rest();
    if (!visible || document.hidden) return;
    const dt = Math.min(0.03, (now - last) / 1000 || 0.016);
    last = now;

    const over = mouse && scene!.matches(':hover');
    open.to = now < scanned ? 1 : over ? 0.85 : 0.6;
    let busy = now < scanned || building;
    if (building && !wave) {
      const r = scene!.getBoundingClientRect();
      wave = { x: r.left, y: r.top + r.height * Math.random(), at: now };
    }
    for (const p of [turnX, turnY, open, away]) busy = spring(p, dt) || busy;

    const a = Math.max(0, away.v);
    world!.style.transform = `translate3d(0, ${(-a * 40).toFixed(1)}px, ${(-a * 120).toFixed(1)}px) rotateX(${(turnX.v + a * 24).toFixed(2)}deg) rotateY(${turnY.v.toFixed(2)}deg)`;
    for (const el of slabs) {
      const depth = Number(el.dataset.depth) * (narrow.matches ? 0.4 : 1);
      el.style.transform = `translate3d(0, ${(-a * depth * 0.9).toFixed(1)}px, ${(depth * (0.55 + open.v * 0.6 + a)).toFixed(1)}px)`;
    }

    if (wave && now - wave.at > 1100) wave = null;
    const boxes = new Map<HTMLElement, DOMRect>();
    if (mouse || wave) for (const p of parts) if (!boxes.has(p.screen)) boxes.set(p.screen, p.screen.getBoundingClientRect());
    for (const p of parts) {
      let to = 0;
      const box = boxes.get(p.screen);
      if (box && box.width) {
        const [px, py] = [box.left + box.width * (p.x + 0.5), box.top + box.height * (p.y + 0.5)];
        if (mouse) to += Math.max(0, 1 - Math.hypot(mouse.x - px, mouse.y - py) / 210) * 0.95;
        if (wave) {
          const d = Math.hypot(wave.x - px, wave.y - py) - (now - wave.at) * 0.75;
          to += Math.max(0, 1 - Math.abs(d) / 110) * 1.5;
          busy = true;
        }
      }
      p.speed += ((to - p.lift) * 130 - p.speed * 16) * dt;
      p.lift += p.speed * dt;
      if (Math.abs(p.speed) > 0.01 || Math.abs(to - p.lift) > 0.004) busy = true;
      const z = p.z * open.v + p.lift * 46 + a * (90 + p.z * 1.6);
      const [dx, dy] = [p.x * a * 210, p.y * a * 170 - a * p.z * 0.8];
      const spin = a * 26;
      p.el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, ${z.toFixed(1)}px) rotateX(${(p.y * -spin).toFixed(1)}deg) rotateY(${(p.x * spin).toFixed(1)}deg)`;
    }
    scene!.classList.toggle('open', open.v > 0.74 && a < 0.25);
    if (busy) raf = requestAnimationFrame(frame);
  }
  const run = () => {
    if (raf || !visible || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  // Back to the still pose from the CSS.
  function rest() {
    for (const el of [world!, ...slabs, ...parts.map((p) => p.el)]) el.style.transform = '';
    scene!.classList.remove('open');
  }

  const hero = scene.closest<HTMLElement>('section')!;
  const onScroll = () => {
    if (!visible) return;
    const from = stacked.matches ? scene.offsetTop * 0.75 : 0;
    away.to = Math.max(0, Math.min(1, (scrollY - from) / (hero.offsetHeight * 0.85 - from * 0.4)));
    // On a phone there is no mouse: the scene turns as it comes up the screen.
    if (!mouse) {
      const r = scene.getBoundingClientRect();
      const mid = (r.top + r.height / 2) / innerHeight - 0.5;
      turnY.to = baseY() + (narrow.matches ? -mid * 14 : 0);
    }
    run();
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' || !visible) return;
      mouse = { x: e.clientX, y: e.clientY };
      turnY.to = baseY() + ((e.clientX / innerWidth) * 2 - 1) * 14;
      turnX.to = 14 - ((e.clientY / innerHeight) * 2 - 1) * 8;
      run();
    },
    { passive: true },
  );
  root.addEventListener('pointerleave', () => {
    mouse = null;
    turnX.to = 14;
    turnY.to = baseY();
    run();
  });
  scene.addEventListener(
    'pointerdown',
    (e) => {
      wave = { x: e.clientX, y: e.clientY, at: performance.now() };
      run();
    },
    { passive: true },
  );
  addEventListener('pkb:scan', (e) => {
    if ((e as CustomEvent<Element>).detail !== scene) return;
    scanned = performance.now() + 2800;
    run();
  });
  addEventListener('pk:build', (e) => {
    const state = (e as CustomEvent<string>).detail;
    building = state === 'start';
    if (state === 'done') {
      const r = scene.getBoundingClientRect();
      scanned = performance.now() + 2600;
      wave = { x: r.left + r.width / 2, y: r.top + r.height / 2, at: performance.now() };
    }
    run();
  });
  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible) onScroll();
  }).observe(hero);
  document.addEventListener('visibilitychange', run);
  new MutationObserver(run).observe(root, { attributes: true, attributeFilter: ['data-motion'] });
}

export {};
