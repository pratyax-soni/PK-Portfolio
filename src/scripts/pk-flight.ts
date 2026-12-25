/**
 * How PK Buddy flies, and his hologram. The flight is a soft spring toward a goal that can change at any moment, so he
 * bends into a new direction in mid-air instead of stopping first. It runs only while he moves. Each frame also tells
 * the flow field where he is ('pkb:wake'), so the lines behind the page part around him.
 */
export interface Flight {
  /** Resolves true on arrival, false when another goal or stop() came first. */
  go(x: number, y: number, lean?: number): Promise<boolean>;
  /** Moves him at once (the page scrolling under him); the spring brings him back. */
  push(dy: number, minY: number, maxY: number): void;
  start(x: number, y: number): void;
  stop(): void;
  readonly speed: number;
}

export function createFlight(
  el: HTMLElement,
  body: HTMLElement,
  onFrame: (vx: number, vy: number, speed: number) => void,
): Flight {
  let [x, y, vx, vy] = [0, 0, 0, 0];
  let [gx, gy, goalLean] = [0, 0, 0]; // the goal
  let [cx, cy] = [0, 0]; // what the spring follows: it eases toward the goal, so he never starts with a jerk
  let lean = 0;
  let raf = 0;
  let last = 0;
  let done: ((ok: boolean) => void) | null = null;

  const settle = (ok: boolean) => {
    const f = done;
    done = null;
    f?.(ok);
  };
  function paint() {
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    body.style.rotate = `${lean.toFixed(1)}deg`;
  }
  function frame(now: number) {
    raf = 0;
    let left = Math.min(0.05, (now - last) / 1000);
    last = now;
    while (left > 0) {
      const dt = Math.min(0.008, left);
      left -= dt;
      const ease = 1 - Math.exp(-dt / 0.13);
      cx += (gx - cx) * ease;
      cy += (gy - cy) * ease;
      vx += ((cx - x) * 34 - vx * 9.6) * dt;
      vy += ((cy - y) * 34 - vy * 9.6) * dt;
      x += vx * dt;
      y += vy * dt;
      const tilt = Math.max(-24, Math.min(24, vx / 38));
      lean += (goalLean + tilt - lean) * (1 - Math.exp(-dt / 0.09));
    }
    const speed = Math.hypot(vx, vy);
    const there = Math.hypot(gx - x, gy - y) < 1.2 && speed < 14 && Math.abs(lean - goalLean) < 0.6;
    if (there) [x, y, vx, vy, lean] = [gx, gy, 0, 0, goalLean];
    paint();
    onFrame(vx, vy, there ? 0 : speed);
    if (speed > 60) {
      const r = el.getBoundingClientRect();
      dispatchEvent(new CustomEvent('pkb:wake', { detail: [r.left + r.width / 2, r.top + r.height * 0.8, vx, vy] }));
    }
    if (there) settle(true);
    else raf = requestAnimationFrame(frame);
  }
  const run = () => {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  return {
    start(sx, sy) {
      [x, y, gx, gy, cx, cy] = [sx, sy, sx, sy, sx, sy];
      vx = vy = lean = goalLean = 0;
      paint();
    },
    go(nx, ny, end = 0) {
      settle(false);
      [gx, gy, goalLean] = [nx, ny, end];
      return new Promise((resolve) => {
        done = resolve;
        run();
      });
    },
    push(dy, minY, maxY) {
      y = Math.max(minY, Math.min(maxY, y + dy));
      run();
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
      vx = vy = 0;
      settle(false);
      el.style.transform = '';
      body.style.rotate = '';
    },
    get speed() {
      return Math.hypot(vx, vy);
    },
  };
}

/** The hologram: a cone of light from his visor onto a part of the page, corner marks and a line reading it. */
export function createHolo(box: HTMLElement) {
  const cone = box.querySelector<HTMLElement>('.holo-cone')!;
  const mark = box.querySelector<HTMLElement>('.holo-mark')!;
  const line = box.querySelector<HTMLElement>('.holo-line')!;
  let running: Animation[] = [];
  const off = () => {
    running.forEach((a) => a.cancel());
    running = [];
  };
  return {
    off,
    scan(eye: { x: number; y: number }, r: DOMRect, ms = 1500) {
      off();
      const pad = 8;
      const top = Math.max(70, r.top - pad);
      const bottom = Math.min(innerHeight - 6, r.bottom + pad);
      const left = Math.max(4, r.left - pad);
      const right = Math.min(document.documentElement.clientWidth - 4, r.right + pad);
      if (bottom - top < 16 || right - left < 16) return;
      // The two corners that are widest apart as seen from his eyes.
      const corners = [[left, top], [right, top], [right, bottom], [left, bottom]];
      const mid = Math.atan2((top + bottom) / 2 - eye.y, (left + right) / 2 - eye.x);
      const turn = ([x, y]: number[]) => {
        const a = Math.atan2(y - eye.y, x - eye.x) - mid;
        return Math.atan2(Math.sin(a), Math.cos(a));
      };
      corners.sort((a, b) => turn(a) - turn(b));
      const [a, b] = [corners[0], corners[3]];
      cone.style.clipPath = `polygon(${eye.x}px ${eye.y}px, ${a[0]}px ${a[1]}px, ${b[0]}px ${b[1]}px)`;
      cone.style.setProperty('--ex', `${eye.x}px`);
      cone.style.setProperty('--ey', `${eye.y}px`);
      Object.assign(mark.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${right - left}px`,
        height: `${bottom - top}px`,
      });
      const h = bottom - top;
      const fade = [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }];
      running = [
        cone.animate(fade, { duration: ms, easing: 'ease-out' }),
        mark.animate(
          [
            { opacity: 0, transform: 'scale(1.06)' },
            { opacity: 1, transform: 'none', offset: 0.18 },
            { opacity: 1, transform: 'none', offset: 0.8 },
            { opacity: 0, transform: 'none' },
          ],
          { duration: ms + 250, easing: 'ease-out' },
        ),
        line.animate([{ transform: 'none' }, { transform: `translateY(${h - 2}px)` }, { transform: 'none' }], {
          duration: ms,
          easing: 'ease-in-out',
        }),
      ];
    },
  };
}
