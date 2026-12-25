/**
 * PK Buddy's 3D body: draws the robot on a small 2D canvas. The robot is a real 3D model rendered ahead of time from 55
 * head angles (scripts/mascot/render.py → public/pk-bot.webp), so there is no WebGL and no 3D library. This file picks the
 * angle, moves the waving arm, and draws the eyes and mouth live on the screen through the same camera, so they sit on
 * the face at every angle. It draws only when something changes; the loop stops by itself when he is still.
 */
export type Face = 'open' | 'happy' | 'joy' | 'star' | 'heart' | 'sleepy';
export type Arm = 'rest' | 'wave' | 'point';
export interface Bot {
  /** Where he looks: left/right and up/down, -1 to 1. */
  look(x: number, y: number): void;
  face(f: Face): void;
  arm(a: Arm): void;
  blink(): void;
  /** Small jets under his boots while he flies. */
  jets(on: boolean): void;
}

// These match render.py.
const [W, SCALE, CX, CY, CAM, HEAD_Y] = [340, 100, 170, 190, 9, 0.25];
const [CROP, COLS, ROWS] = [270, 11, 5];
const BODY_H = 425; // body layers go down to his boots
const CANVAS_H = 470; // and below them there is room for the jets
const PAD = 40; // extra room on the left for the waving and pointing arm (.pkb-fig in ChatWidget.astro)
const SCREEN_Z = 0.752;
const SHOULDER = [CX - 72, CY + 98] as const;

type P = [number, number];
const arc = (x: number, y: number, r: number, from: number, to: number, ry = r): P[] =>
  Array.from({ length: 17 }, (_, i) => {
    const a = from + ((to - from) * i) / 16;
    return [x + Math.cos(a) * r, y + Math.sin(a) * ry];
  });
const star = (x: number, y: number): P[] =>
  Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.085 : 0.185;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });
const heart = (x: number, y: number): P[] =>
  Array.from({ length: 28 }, (_, i) => {
    const t = (i / 28) * Math.PI * 2;
    return [x + 0.01 * 16 * Math.sin(t) ** 3, y + 0.0105 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))];
  });

export async function createBot(canvas: HTMLCanvasElement, calm: () => boolean): Promise<Bot | null> {
  const ctx = canvas.getContext('2d');
  const sheet = new Image();
  sheet.src = '/pk-bot.webp';
  try {
    await sheet.decode();
  } catch {
    return null;
  }
  if (!ctx) return null;
  canvas.width = W + PAD;
  canvas.height = CANVAS_H;

  let face: Face = 'open';
  let arm: Arm = 'rest';
  let tx = 0,
    ty = 0,
    yaw = 0,
    pitch = 0,
    vy = 0,
    vp = 0;
  let lid = 1; // 1 open, 0 closed
  let blinkAt = -1;
  let armAngle = 118; // degrees from raised: hanging down is out of sight behind the resting arm
  let armShown = 0;
  let armAt = 0;
  let flying = false;
  let thrust = 0; // 0 off, 1 full
  let raf = 0,
    last = 0;

  const layer = (i: number) => [i * W, ROWS * CROP, W, BODY_H] as const;

  function draw() {
    const c = ctx!;
    const col = Math.max(0, Math.min(COLS - 1, Math.round(yaw / 10) + 5));
    const row = Math.max(0, Math.min(ROWS - 1, 2 - Math.round(pitch / 12)));
    c.setTransform(1, 0, 0, 1, PAD, 0);
    c.clearRect(-PAD, 0, W + PAD, CANVAS_H);
    if (thrust > 0.03) {
      for (const s of [-1, 1]) {
        const x = CX + s * 28;
        const len = (44 + Math.sin(last / 34 + s) * 7) * thrust;
        const g = c.createLinearGradient(0, 404, 0, 408 + len);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.35, '#8fb0ff');
        g.addColorStop(1, 'rgb(91 123 255 / 0)');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x - 13, 404);
        c.quadraticCurveTo(x - 11, 408 + len * 0.6, x, 408 + len);
        c.quadraticCurveTo(x + 11, 408 + len * 0.6, x + 13, 404);
        c.fill();
      }
    }
    c.drawImage(sheet, ...layer(armShown ? 1 : 0), 0, 0, W, BODY_H);
    if (armShown) {
      c.save();
      c.translate(...SHOULDER);
      c.rotate((-armAngle * Math.PI) / 180);
      c.translate(-SHOULDER[0], -SHOULDER[1]);
      c.drawImage(sheet, ...layer(2), 0, 0, W, BODY_H);
      c.restore();
    }
    c.drawImage(sheet, col * W, row * CROP, W, CROP, 0, 0, W, CROP);

    // The face, on the screen's plane, turned like the head picture being shown.
    const a = ((col - 5) * 10 * Math.PI) / 180;
    const b = ((2 - row) * 12 * Math.PI) / 180;
    const at = ([x, y]: P): P => {
      const y1 = y * Math.cos(b) + SCREEN_Z * Math.sin(b);
      const z1 = SCREEN_Z * Math.cos(b) - y * Math.sin(b);
      const x2 = x * Math.cos(a) + z1 * Math.sin(a);
      const z2 = z1 * Math.cos(a) - x * Math.sin(a);
      const k = (SCALE * CAM) / (CAM - z2);
      return [CX + x2 * k, CY - (y1 + HEAD_Y) * k];
    };
    const path = (pts: P[], close: boolean) => {
      c.beginPath();
      pts.forEach((p, i) => (i ? c.lineTo(...at(p)) : c.moveTo(...at(p))));
      if (close) c.closePath();
    };
    const fill = (pts: P[]) => {
      path(pts, true);
      c.fill();
    };
    const line = (pts: P[]) => {
      path(pts, false);
      c.stroke();
    };
    c.fillStyle = c.strokeStyle = face === 'heart' ? '#ff8f8a' : face === 'star' ? '#ffc46b' : '#a9c6ff';
    c.shadowColor = face === 'heart' ? '#ff5a4d' : face === 'star' ? '#f97316' : '#5b7bff';
    c.shadowBlur = 12;
    c.lineWidth = 7;
    c.lineCap = c.lineJoin = 'round';
    // Pupils drift a little further than the head, so the look starts with the eyes.
    const ex = Math.max(-0.07, Math.min(0.07, tx * 0.07));
    const ey = 0.05 + Math.max(-0.05, Math.min(0.05, ty * 0.05));
    for (const s of [-1, 1]) {
      const x = s * 0.32 + ex;
      if (lid < 0.25 && face !== 'happy' && face !== 'joy') line([[x - 0.09, ey], [x + 0.09, ey]]);
      else if (face === 'open') fill(arc(x, ey, 0.085, 0, Math.PI * 2, 0.15 * lid));
      else if (face === 'star') fill(star(x, ey));
      else if (face === 'heart') fill(heart(x, ey));
      else if (face === 'sleepy') line(arc(x, ey + 0.03, 0.1, Math.PI, Math.PI * 2, 0.06));
      else line(arc(x, ey - 0.06, 0.11, Math.PI, 0, 0.12));
    }
    if (face === 'joy' || face === 'star' || face === 'heart') fill([...arc(ex, -0.17, 0.1, Math.PI, Math.PI * 2, 0.12)]);
    else if (face === 'sleepy') fill(arc(ex, -0.2, 0.035, 0, Math.PI * 2));
    else line(arc(ex, -0.15, 0.085, Math.PI * 1.08, Math.PI * 1.92, 0.07));
    c.shadowBlur = 0;
  }

  // True while something still moves.
  function step(now: number): boolean {
    const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
    last = now;
    let busy = false;
    if (calm()) {
      yaw = tx * 50;
      pitch = ty * 24;
      vy = vp = thrust = 0;
      lid = 1;
      blinkAt = -1;
      armShown = arm === 'rest' ? 0 : 1;
      armAngle = arm === 'point' ? 80 : 0;
      return false;
    }
    // A soft spring turns the head.
    vy += ((tx * 50 - yaw) * 70 - vy * 14) * dt;
    vp += ((ty * 24 - pitch) * 70 - vp * 14) * dt;
    yaw += vy * dt;
    pitch += vp * dt;
    if (Math.abs(vy) + Math.abs(vp) > 0.6 || Math.abs(tx * 50 - yaw) + Math.abs(ty * 24 - pitch) > 0.6) busy = true;
    if (flying || thrust) {
      thrust += ((flying ? 1 : 0) - thrust) * Math.min(1, dt * 9);
      if (!flying && thrust < 0.03) thrust = 0;
      busy = true;
    }
    if (blinkAt >= 0) {
      const t = (now - blinkAt) / 170;
      lid = t >= 1 ? 1 : Math.abs(1 - 2 * t);
      if (t >= 1) blinkAt = -1;
      else busy = true;
    }
    if (arm !== 'rest' || armShown) {
      const t = (now - armAt) / 1000;
      const goal = arm === 'rest' ? 118 : arm === 'point' ? 80 + Math.max(0, Math.sin(t * 7)) * 5 : Math.sin(t * 8.5) * 13;
      armAngle += (goal - armAngle) * Math.min(1, dt * (arm === 'rest' ? 9 : 11));
      armShown = arm === 'rest' && armAngle > 112 ? 0 : 1;
      if (!armShown) armAngle = 118;
      busy = true;
    }
    return busy;
  }
  function frame(now: number) {
    raf = 0;
    const busy = step(now);
    draw();
    if (busy) raf = requestAnimationFrame(frame);
  }
  const wake = () => {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  draw();

  return {
    look(x, y) {
      tx = Math.max(-1, Math.min(1, x));
      ty = Math.max(-1, Math.min(1, y));
      wake();
    },
    face(f) {
      if (f === face) return;
      face = f;
      wake();
    },
    arm(a) {
      if (a === arm) return;
      arm = a;
      armAt = performance.now();
      wake();
    },
    blink() {
      blinkAt = performance.now();
      wake();
    },
    jets(on) {
      flying = on;
      wake();
    },
  };
}
