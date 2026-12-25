"""Renders PK Buddy, the site's 3D robot mascot, to picture layers.  Needs Python with numpy.

    py scripts/mascot/render.py OUT_DIR [--preview | --body]      then: node scripts/mascot/pack.mjs OUT_DIR

The robot is a real 3D model (distance fields: rounded boxes, cylinders, capsules) ray-marched on the CPU with studio
lights, soft shadows and reflections. Layers: the head from 55 angles (11 left-right x 5 up-down), the body with both
arms down, the body without the waving arm, and the waving arm. The face is NOT drawn here: src/scripts/pk-bot.ts draws
the eyes and mouth live on the dark screen, using the same camera, so CAM, SCALE, HEAD_C and the angles must match there.
Idea (a head that watches the cursor, quick expressions): page-mascot by Kamran Ahmed, MIT. Model and code are our own.
"""
import sys
from multiprocessing import Pool
import numpy as np

W, H, SCALE, CX, CY, CAM = 340, 345, 100.0, 170.0, 190.0, 9.0
BODY_H = 425                                    # the body layers are taller: they go down to his boots
HEAD_C = np.array([0.0, 0.25, 0.0], np.float32)
YAWS = [-50 + 10 * i for i in range(11)]
PITCHES = [24, 12, 0, -12, -24]
SS = 2

BLUE = (0.05, 0.105, 0.66); PEARL = (0.80, 0.83, 0.90); DARK = (0.045, 0.055, 0.085)
SCREEN = (0.006, 0.009, 0.022); ORANGE = (1.0, 0.17, 0.01)
# material: base colour, gloss (reflection strength), highlight sharpness, own light
MATS = [(BLUE, .5, 90, 0), (PEARL, .38, 60, 0), (DARK, .3, 40, 0), (SCREEN, .85, 260, 0), (ORANGE, .4, 80, .55), ((.16, .30, 1.0), .3, 60, .5)]

def ln(v): return np.sqrt((v * v).sum(-1))
def rbox(p, b, r):
    q = np.abs(p) - (np.array(b, np.float32) - r)
    return ln(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def cap(p, a, b, r):
    a, b = np.array(a, np.float32), np.array(b, np.float32); ba = b - a; pa = p - a
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    return ln(pa - h[:, None] * ba) - r
def cyl(p, axis, r, h, e):                      # rounded cylinder through the origin
    o = [i for i in range(3) if i != axis]
    dx = np.hypot(p[:, o[0]], p[:, o[1]]) - r + e; dy = np.abs(p[:, axis]) - h + e
    return np.minimum(np.maximum(dx, dy), 0) + np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) - e
def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25
def off(p, x, y, z): return p - np.array([x, y, z], np.float32)

def pick(ds):
    d = np.stack([x[0] for x in ds]); i = d.argmin(0)
    return d.min(0), np.array([x[1] for x in ds])[i]

def head(p):                                    # p in the head's own space
    shell = rbox(p, (1.0, .76, .80), .52)
    q = np.abs(p[:, :2]) - (np.array([.77, .50], np.float32) - .30)
    window = np.maximum(np.hypot(np.maximum(q[:, 0], 0), np.maximum(q[:, 1], 0)) + np.minimum(q.max(-1), 0) - .30, -p[:, 2])
    carved = np.maximum(shell, -np.maximum(window, -(shell + .055)))   # a shallow window, with the screen at its bottom
    seam = np.where((np.abs(np.abs(p[:, 0]) - .42) < .012) & (p[:, 1] > .5) & (p[:, 2] > -.6), .008, 0)
    m = np.abs(p) * np.array([1, 0, 0], np.float32) + p * np.array([0, 1, 1], np.float32)
    return pick([
        (carved + seam, 0),
        (np.maximum(shell + .05, window + .004), 3),
        (cyl(off(m, 1.03, -.02, 0), 0, .33, .10, .05), 1),
        (cyl(off(m, 1.13, -.02, 0), 0, .20, .045, .03), 5),
        (cyl(off(p, 0, .77, 0), 1, .15, .05, .035), 2),
        (cap(p, (0, .75, 0), (0, 1.02, 0), .042), 1),
        (ln(off(p, 0, 1.13, 0)) - .135, 4)])

def arm_rest(p, s):
    return [(ln(off(p, .72 * s, -.98, 0)) - .235, 0), (cap(p, (.80 * s, -1.05, .03), (.90 * s, -1.42, .10), .13), 2),
            (cap(p, (.895 * s, -1.42, .10), (.905 * s, -1.48, .105), .155), 0), (rbox(off(p, .915 * s, -1.64, .12), (.14, .17, .12), .11), 1)]
def leg(p, s):                                  # a short leg in a blue boot
    boot = np.maximum(rbox(off(p, .27 * s, -2.03, .07), (.215, .20, .29), .17), -(p[:, 1] + 2.16))
    return [(cap(p, (.25 * s, -1.65, 0), (.27 * s, -1.92, 0), .125), 2), (boot, 0)]
def body(p, left=True):
    torso = rbox(off(p, 0, -1.22, 0), (.70, .56, .48), .36)
    ds = [(torso, 1), (cyl(off(p, 0, -.55, 0), 1, .27 + .018 * np.sin(p[:, 1] * 60), .24, .04), 2),
          (cyl(off(p, 0, -.70, 0), 1, .40, .06, .05), 0)] + arm_rest(p, 1) + leg(p, 1) + leg(p, -1)
    if left: ds += arm_rest(p, -1)
    return pick(ds)
def arm(p):                                     # raised: shoulder, forearm, cuff, mitten with a thumb
    hand = smin(rbox(off(p, -1.235, -.23, .12), (.15, .19, .105), .10), cap(p, (-1.13, -.30, .16), (-1.01, -.20, .20), .055), .05)
    return pick([(ln(off(p, -.72, -.98, 0)) - .235, 0), (cap(p, (-.74, -.96, 0), (-1.06, -.88, .05), .125), 2),
                 (cap(p, (-1.06, -.88, .05), (-1.20, -.52, .11), .125), 2), (cap(p, (-1.195, -.50, .11), (-1.215, -.43, .115), .155), 0), (hand, 1)])

def logo():
    """The PK mark's letters, 480px = 48 units (src/brand/mark.ts)."""
    x, y = np.meshgrid((np.arange(480) + .5) / 10, (np.arange(480) + .5) / 10)
    k = np.where(y < 24, 24 - y, y - 24) / 12                                  # 0 at the waist of the K, 1 at its ends
    on = (x > 9) & (x < 14) & (y > 12) & (y < 36) | (x >= 14) & (np.hypot(x - 14, y - 19.5) < 7.5)
    on |= (x > 24.5) & (x < 29) & (y > 12) & (y < 36) | (k < 1) & (x > 29 + 5 * k) & (x < 33.5 + 5.5 * k) & (x > 29)
    return on.astype(np.float32)
LOGO = logo()

def rot(yaw, pitch):                            # head space -> world; +yaw looks to the viewer's right, +pitch looks up
    a, b = np.radians(yaw), np.radians(pitch)
    ry = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
    rx = np.array([[1, 0, 0], [0, np.cos(b), np.sin(b)], [0, -np.sin(b), np.cos(b)]])
    return (ry @ rx).astype(np.float32)

def unit(v): v = np.array(v, np.float32); return v / np.linalg.norm(v)
KEY, FILL, RIM = unit((-.55, .75, .75)), unit((.8, .15, .7)), unit((.7, .45, -.75))
def smooth(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def env(r):                                     # what the glossy parts reflect: dim room, big softbox, side strip
    up = r[:, 1:2] * .5 + .5
    c = np.array([.10, .12, .18]) * (1 - up) + np.array([.55, .64, .92]) * up
    box = smooth(r @ KEY, .80, .90); strip = smooth(r @ unit((.95, .15, .35)), .90, .96) * .7
    return c * .55 + (box * 1.7)[:, None] + strip[:, None] * np.array([.5, .65, 1.2])

def render(job):
    kind, yaw, pitch = job
    rows = H if kind == 'head' else BODY_H
    w, h = W * SS, rows * SS
    X, Y = np.meshgrid((np.arange(w) + .5) / SS, (np.arange(h) + .5) / SS)
    dirs = np.stack([(X - CX) / SCALE, (CY - Y) / SCALE, np.full_like(X, -CAM)], -1).reshape(-1, 3).astype(np.float32)
    dirs /= ln(dirs)[:, None]
    org = np.array([0, 0, CAM], np.float32)
    R = rot(yaw, pitch)
    def sdf(p):
        if kind == 'head': return head((p - HEAD_C) @ R)
        if kind == 'arm': return arm(p)
        return body(p, kind == 'body')
    t = np.full(len(dirs), CAM - 1.75, np.float32); live = np.arange(len(dirs)); hit = np.zeros(len(dirs), bool); mat = np.zeros(len(dirs), int)
    for _ in range(90):
        d, m = sdf(org + dirs[live] * t[live, None])
        done = d < .0012
        hit[live[done]] = True; mat[live[done]] = m[done]
        t[live] += np.where(done, 0, d * .92)
        live = live[~done & (t[live] < CAM + 1.6)]
        if not len(live): break
    i = np.where(hit)[0]; p = org + dirs[i] * t[i, None]; v = -dirs[i]; m = mat[i]
    e = .0025; n = np.zeros_like(p)
    for s in ((1, -1, -1), (-1, -1, 1), (-1, 1, -1), (1, 1, 1)):
        k = np.array(s, np.float32); n += k * sdf(p + k * e)[0][:, None]
    n /= ln(n)[:, None] + 1e-9
    ao = np.zeros(len(i), np.float32)
    for a in (.05, .12, .24): ao += np.maximum(a - sdf(p + n * a)[0], 0) / a
    ao = np.clip(1 - ao * .42, .15, 1)
    sh = np.ones(len(i), np.float32); s = np.full(len(i), .04, np.float32)
    for _ in range(12):
        d = sdf(p + n * .01 + KEY * s[:, None])[0]; sh = np.minimum(sh, np.clip(9 * d / s, 0, 1)); s += np.clip(d, .03, .22)
    if kind in ('body', 'bodyless', 'arm'):      # the resting head throws its shade on the shoulders
        q = p + n * .02; s = np.full(len(i), .05, np.float32); hs = np.ones(len(i), np.float32)
        for _ in range(14):
            d = head(q + KEY * s[:, None] - HEAD_C)[0]; hs = np.minimum(hs, np.clip(5 * d / s, 0, 1)); s += np.clip(d, .04, .25)
        sh *= .25 + .75 * hs; ao *= np.clip(.45 + head(q - HEAD_C)[0] * 1.1, .45, 1)
    base = np.array([x[0] for x in MATS])[m]; gloss = np.array([x[1] for x in MATS])[m]; sharp = np.array([x[2] for x in MATS])[m]; glow = np.array([x[3] for x in MATS])[m]
    if kind in ('body', 'bodyless'):
        u = (p[:, 0] + .20) / .0118 / 48 * 480 + 0; vv = (-(p[:, 1] + 1.0)) / .0118 / 48 * 480
        u, vv = u * .1 * 10 + 60, vv + 60
        ok = (p[:, 2] > .2) & (u >= 0) & (u < 479) & (vv >= 0) & (vv < 479) & (m == 1)
        a = np.zeros(len(i)); a[ok] = LOGO[vv[ok].astype(int), u[ok].astype(int)]
        base = base * (1 - a[:, None]) + np.array([.02, .035, .16]) * a[:, None]
        c = (p[:, 2] > .2) & (m == 1) & (p[:, 0] > .185) & (p[:, 0] < .245) & (p[:, 1] < -1.255) & (p[:, 1] > -1.30)
        base[c] = BLUE
    wrap = lambda l: np.clip((n @ l + .25) / 1.25, 0, 1)
    diff = (wrap(KEY) * sh * 1.55)[:, None] * np.array([1, .97, .92]) + (wrap(FILL) * .42)[:, None] * np.array([.75, .85, 1.1])
    diff += (np.clip(n[:, 1] * .5 + .5, 0, 1) * .42)[:, None] * np.array([.8, .88, 1.05]) + .10
    r = 2 * (n * v).sum(-1)[:, None] * n - v
    fres = .06 + .94 * np.clip(1 - (n * v).sum(-1), 0, 1) ** 4.5
    half = KEY + v; half /= ln(half)[:, None]
    spec = np.clip((n * half).sum(-1), 0, 1) ** sharp * sh * gloss * 1.3
    rim = np.clip(n @ RIM, 0, 1) ** 1.5 * np.clip(1 - (n * v).sum(-1), 0, 1) ** 1.6
    col = base * diff * ao[:, None] + env(r) * (fres * gloss * ao)[:, None] + env(r) * (gloss * .05)[:, None]
    col += spec[:, None] + rim[:, None] * np.array([.35, .5, 1.3]) + base * glow[:, None]
    col = col * .72
    col = np.clip(col * (2.51 * col + .03) / (col * (2.43 * col + .59) + .14), 0, 1) ** (1 / 2.2)
    out = np.zeros((h * w, 4), np.float32); out[i, :3] = col; out[i, 3] = 1
    out = out.reshape(rows, SS, W, SS, 4).mean((1, 3))
    a = out[..., 3:]; out[..., :3] = np.where(a > 0, out[..., :3] / np.maximum(a, 1e-6), 0)
    name = f'{kind}_{YAWS.index(yaw)}_{PITCHES.index(pitch)}' if kind == 'head' else kind
    (out * 255 + .5).astype(np.uint8).tofile(f'{sys.argv[1]}/{name}.rgba')                # 340 x 345 (body layers 340 x 425), packed by pack.mjs
    return name

if __name__ == '__main__':
    parts = [('body', 0, 0), ('bodyless', 0, 0), ('arm', 0, 0)]
    heads = [] if '--body' in sys.argv else [('head', 0, 0), ('head', -40, -12), ('head', 30, 12)] if '--preview' in sys.argv else [('head', y, q) for q in PITCHES for y in YAWS]
    with Pool(3) as pool:
        for n in pool.imap_unordered(render, parts + heads): print(n, flush=True)
