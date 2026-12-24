import json, math, struct, sys
import numpy as np

face_path, out_dir = sys.argv[sys.argv.index('--') + 1:][:2]
FACE = json.load(open(face_path))
P = FACE['params']
rng = np.random.default_rng(11)

SKIN, HAIR, SATIN, LACE = 0, 1, 2, 3
ATLAS = FACE['atlas']


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Mesh:
    def __init__(self):
        self.v, self.n, self.uv, self.mat, self.tip, self.tone, self.sway, self.run, self.f, self.count = [], [], [], [], [], [], [], [], [], 0

    def add(self, v, n, uv, f, mat, tip=0.0, tone=0.5, sway=0.0, run=(0, -1, 0)):
        k = len(v)
        self.run.append(unit(np.broadcast_to(np.asarray(run, float), (k, 3)).copy()))
        full = lambda x: np.broadcast_to(np.asarray(x, float), (k,)).copy()
        self.v.append(v); self.n.append(unit(n)); self.uv.append(uv)
        self.mat.append(full(mat)); self.tip.append(full(tip)); self.tone.append(full(tone)); self.sway.append(full(sway))
        self.f.append(np.asarray(f, int) + self.count)
        self.count += k

    def done(self):
        self.parts = list(self.f)
        for key in ('v', 'n', 'uv', 'mat', 'tip', 'tone', 'sway', 'run', 'f'):
            setattr(self, key, np.concatenate(getattr(self, key)))


M = Mesh()


def grid_faces(rows, cols, closed=False):
    f = []
    for i in range(rows - 1):
        for j in range(cols if closed else cols - 1):
            a, b = i * cols + j, i * cols + (j + 1) % cols
            f += [[a, b, a + cols], [b, b + cols, a + cols]]
    return f


def grid_normals(p):
    du = np.gradient(p, axis=1)
    dv = np.gradient(p, axis=0)
    return unit(np.cross(du, dv))


def region(name, u, v):
    x, y, w, h = ATLAS['regions'][name]
    return np.stack([(x + u * w) / ATLAS['w'], (y + v * h) / ATLAS['h']], -1)


def finer(v, f, n, uv, loop):
    edges, nv, nn, nuv, out = {}, list(v), list(n), list(uv), []

    def mid(a, b):
        key = (min(a, b), max(a, b))
        if key not in edges:
            m = (v[a] + v[b]) / 2
            pull = -(((m - v[a]) @ n[a]) * n[a] + ((m - v[b]) @ n[b]) * n[b]) / 2
            edges[key] = len(nv)
            nv.append(m + pull * .8)
            nn.append(unit(n[a] + n[b]))
            nuv.append((uv[a] + uv[b]) / 2)
        return edges[key]

    for a, b, c in f:
        ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
        out += [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]
    ring = []
    for i, a in enumerate(loop):
        ring += [a, mid(a, loop[(i + 1) % len(loop)])]
    nv = np.array(nv)
    for i in range(1, len(ring), 2):
        q = [nv[ring[(i + o) % len(ring)]] for o in (-3, -1, 1, 3)]
        nv[ring[i]] = (-q[0] + 9 * q[1] + 9 * q[2] - q[3]) / 16
    return nv, np.array(out), np.array(nn), np.array(nuv), ring
def head():
    v = np.array(FACE['v'], float)
    f = np.array(FACE['f'], int)
    uv = np.array(FACE['uv'], float)
    oval = FACE['oval']
    v[:, 2] -= 55 * smooth(35, 125, v[:, 1])
    n = np.zeros_like(v)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if fn[:, 2].sum() < 0:
        f = f[:, ::-1]
        fn = -fn
    for k in range(3):
        np.add.at(n, f[:, k], fn)
    n = unit(n)
    v, f, n, uv, oval = finer(v, f, n, uv, oval)
    ring = v[oval]
    rings, uvs = [ring], [uv[oval]]
    back = np.array([0, 60, P['skull_back']])
    centre = ring.mean(0)
    steps = 7
    for i in range(1, steps):
        t = i / steps
        swell = 1 + 0.10 * math.sin(math.pi * min(1, t * 1.5))
        shrink = math.sqrt(max(0, 1 - t ** 2.4)) * swell
        z = ring[:, 2] * (1 - t) + back[2] * t
        xy = centre[:2] * (1 - t) + back[:2] * t + (ring[:, :2] - centre[:2]) * shrink
        chin = smooth(centre[1], ring[:, 1].min(), ring[:, 1])
        xy[:, 1] += chin * 95 * smooth(0, .75, t)
        rings.append(np.concatenate([xy, z[:, None]], 1))
        pull = uv[oval] + (uv[oval].mean(0) - uv[oval]) * 0.05 * min(i, 3)
        uvs.append(pull)
    grid = np.stack(rings)
    cols = len(oval)
    closed = np.concatenate([grid, grid[:, :1]], 1)
    gn = grid_normals(closed)[:, :-1]
    out = grid - np.array([0, 40, -230])
    if (gn * out).sum() < 0:
        gn = -gn
    gn[0] = n[oval]
    n[oval] = unit(n[oval] + gn[1] * .6)
    gn[0] = n[oval]
    M.add(v, n, uv, f, SKIN)
    M.add(grid.reshape(-1, 3), gn.reshape(-1, 3), np.stack(uvs).reshape(-1, 2), grid_faces(steps, cols, True), SKIN)
RX, RY, RZ = P['hair_rx'], P['hair_ry'], P['hair_rz']
CZ = P['hair_cz']


def shell(az, rise, k=1.0):
    return np.stack([RX * k * rise * np.sin(az), np.zeros_like(rise), CZ + RZ * k * rise * np.cos(az)], -1)


def lock_path(az, end, k, sweep, flick, start=84.0, rows=12, wave=0.0, hook=0.0, root=0.0):
    e = np.radians(np.linspace(start, 0, 40))
    r = np.cos(e) ** 0.92
    y = RY * k * np.sin(e)
    low = np.linspace(0, 1, 40)[1:]
    if end < 0:
        yy = low * end
        d = -yy / 560
        rr = 1 + 0.035 * np.sin(np.clip(d, 0, 1) * math.pi) - P['tuck'] * np.clip(d, 0, 1.2) ** 2 + flick * low ** 4
        r, y = np.concatenate([r, rr]), np.concatenate([y, yy])
    else:
        keep = y >= end
        r, y = r[keep], y[keep]
    t = np.linspace(0, 1, len(y))
    length = np.concatenate([[0], np.cumsum(np.hypot(np.diff(r) * RX, np.diff(y)))])
    s = length / length[-1]
    a = az + sweep * s ** 3 + wave * np.sin(s * math.pi * 1.6) * s + hook * s ** 7
    p = shell(a, r, k)
    p[:, 1] = y
    at = root + (1 - root) * np.linspace(0, 1, rows) ** 0.85
    return np.stack([np.interp(at, s, p[:, i]) for i in range(3)], -1), at, length[-1]


def add_lock(az, end, width, k=1.0, sweep=0.0, flick=0.05, tone=0.5, start=84.0, thick=0.26, rows=None, taper=0.34, wave=0.0, hook=0.0, root=0.0):
    rows = rows or (11 if width > 38 else 8)
    p, s, length = lock_path(az, end, k, sweep, flick, start, rows, wave, hook, root)
    t = unit(np.gradient(p, axis=0))
    axis = np.stack([np.zeros(len(p)), np.minimum(p[:, 1], 0) * 0 + np.clip(p[:, 1], 0, None) * .8, np.full(len(p), CZ)], -1)
    n = p - axis
    n = unit(n - (n * t).sum(-1, keepdims=True) * t)
    b = np.cross(t, n)
    ring = np.hypot(p[:, 0] / RX, (p[:, 2] - CZ) / RZ)
    w = width * np.minimum(1, 0.16 + ring * 1.0)
    w = w * np.maximum(0, 1 - np.clip((s - taper) / (1 - taper), 0, 1) ** 1.75)
    if root:
        w = w * smooth(root - .02, root + .22, s)
    phi = np.radians([-90, -48, 0, 48, 90] if width > 24 else [-90, 0, 90])
    ribs = len(phi)
    pos = p[:, None] + b[:, None] * (w[:, None] * np.sin(phi))[..., None] + n[:, None] * (thick * w[:, None] * (np.cos(phi) * 1.75 - .75))[..., None]
    nrm = b[:, None] * (np.sin(phi) * 0.95)[None, :, None] + n[:, None] * (np.cos(phi) + 0.32)[None, :, None]
    slice_ = min(1.0, width * 2 / P['strand_px'])
    u0 = rng.uniform(0, 1 - slice_)
    u = u0 + slice_ * np.linspace(0, 1, ribs)
    v0 = rng.uniform(0, .15)
    uv = region('hair', np.broadcast_to(u, (len(p), ribs)), np.broadcast_to((v0 + s * .84)[:, None], (len(p), ribs)))
    depth = pos[..., 1]
    line = P['tip_line'] + rng.uniform(-35, 35)
    tip = smooth(line + 70, line - 95, depth) if end < P['tip_line'] else np.zeros_like(depth)
    sway = np.clip(-depth - 20, 0, None) * smooth(0, 300, -depth) * 0.75
    M.add(pos.reshape(-1, 3), nrm.reshape(-1, 3), uv.reshape(-1, 2), grid_faces(rows, ribs), HAIR, tip.ravel(), tone, sway.ravel(), np.repeat(t, ribs, 0))


def hair_end(deg):
    knots = P['ends']
    return np.interp(abs(deg), [k[0] for k in knots], [k[1] for k in knots])


def cap():
    az = np.radians(np.linspace(-180, 180, 37))
    rows = 9
    grid, tips = [], []
    for a in az:
        d = abs(math.degrees(a))
        end = np.interp(d, [0, 40, 52, 70, 180], [150, 110, -230, -360, -330])
        p, s, _ = lock_path(a, end, 0.945, 0, 0, 89.0, rows)
        grid.append(p)
    g = np.stack(grid, 1)
    n = g - np.array([0, 0, CZ])
    n[..., 1] = np.clip(n[..., 1], 0, None)
    u, v = np.meshgrid(np.linspace(0.02, .98, 37), np.linspace(.02, .98, rows))
    sway = np.clip(-g[..., 1] - 20, 0, None) * smooth(0, 300, -g[..., 1]) * .75
    M.add(g.reshape(-1, 3), n.reshape(-1, 3), region('hair', u, v).reshape(-1, 2), grid_faces(rows, 37), HAIR, smooth(P['tip_line'] + 70, P['tip_line'] - 95, g[..., 1]).ravel(), 0.12, sway.ravel(), np.gradient(g, axis=0).reshape(-1, 3))


def hair():
    cap()
    j = lambda x: rng.uniform(-x, x)

    def wisps(deg, end, k, sweep, flick, tone, wave, count, root):
        for _ in range(count):
            o = rng.choice([-1, 1])
            add_lock(math.radians(deg + o * (3 + abs(j(5)))), end * (.93 + j(.10)), 8 + j(3), k + .02, sweep + o * (.05 + abs(j(.10))), flick + j(.07), np.clip(tone + .1 + j(.2), 0, 1), rows=8, taper=.45, wave=wave, hook=j(.10), root=root + j(.06))

    for i in range(26):
        deg = -180 + (i + .5) * 360 / 26 + j(3)
        if abs(deg) > 46:
            add_lock(math.radians(deg), hair_end(deg) - 25 + j(50), 78 + j(8), 0.965, j(.12), .05 + j(.06), .32 + j(.08), taper=.56, wave=j(.05), hook=j(.08))
    for i in range(24):
        deg = -180 + (i + .5) * 15 + j(4)
        if abs(deg) < 37:
            continue
        side = math.copysign(1, deg)
        end, width, sweep, wave = hair_end(deg) + j(60), 76 + j(10), side * .04 + j(.14), j(.08)
        flick, tone = .13 + j(.08), .5 + j(.16)
        add_lock(math.radians(deg), end, width, 1.0, sweep, flick, tone, taper=.46, wave=wave, hook=-side * .07 + j(.08))
        for o in (-1, 1):
            add_lock(math.radians(deg + o * (6 + j(1.5))), end * (.82 + j(.10)), 36 + j(6), 1.014, sweep + o * (.08 + j(.05)), flick + .05 + j(.05), tone + j(.12), taper=.4, wave=wave, hook=-o * (.08 + j(.05)))
        wisps(deg, end, 1.01, sweep, flick, tone, wave, 3 if abs(deg) < 130 else 1, .38)
    for i in range(22):
        deg = -180 + (i + .5) * 360 / 22 + j(6)
        if abs(deg) < 44:
            continue
        add_lock(math.radians(deg), hair_end(deg) * (.58 + j(.16)), 42 + j(8), 1.036, j(.20), .12 + j(.06), .60 + j(.16), taper=.3, wave=j(.10), hook=j(.12))
    for deg, end, width, sweep, k, tone in P['bangs']:
        lean = math.copysign(1, sweep)
        add_lock(math.radians(deg), end, width, k, math.radians(sweep), 0.02, tone, 84.0, 0.27, None, .38 if width > 20 else .5, lean * .018 + j(.02), lean * (.035 + abs(j(.03))))
        if width > 40 and abs(deg) < 40:
            for o in (-1, 1):
                add_lock(math.radians(deg + o * 4.5), end + 14 + j(26), 9 + j(2), k + .024, math.radians(sweep) + o * .03, .02, tone + .12, rows=8, taper=.45, hook=o * .05, root=.45)
def band_point(th, k=1.04):
    x = RX * k * np.sin(th)
    y = RY * k * np.cos(th)
    z = P['band_z'] - 95 * (1 - np.cos(th))
    return np.stack([x, y, z], -1)


def headband():
    th = np.radians(np.linspace(-97, 97, 41))
    c = band_point(th, 1.055)
    out = unit(np.stack([np.sin(th) / RX, np.cos(th) / RY, 0 * th], -1))
    fwd = np.array([0, 0, 1.0])
    across = np.linspace(-1, 1, 5)
    pos = c[:, None] + fwd * (across * P['band_w'])[None, :, None] + out[:, None] * (10 * (1 - across ** 2))[None, :, None]
    nrm = out[:, None] * 1.0 + fwd * (across * .7)[None, :, None]
    M.add(pos.reshape(-1, 3), nrm.reshape(-1, 3), np.zeros((pos.shape[0] * 5, 2)), grid_faces(41, 5), SATIN, 0, 0.35)

    count = P['petals']
    span = P['petal_span']
    for i in range(count):
        a = math.radians(-span + 2 * span * i / (count - 1))
        base = band_point(np.array(a), 1.03)
        o = unit(np.array([math.sin(a) / RX, math.cos(a) / RY, 0]))
        side = np.array([o[1], -o[0], 0])
        lean = 0.10 if i % 2 else -0.06
        size = P['petal'] * (1 - .16 * (abs(a) / math.radians(span)) ** 2)
        u = np.linspace(0, 1, 5)
        v = np.linspace(0, 1, 5)
        U, V = np.meshgrid(u, v)
        up = 1 - V
        bulge = (1 - (2 * U - 1) ** 2) * (0.3 + up * .7) * 30 - 26 * (up ** 2)
        pos = base + side * ((U - .5) * size * 1.06)[..., None] + o * (up * size)[..., None] + fwd * (bulge + up * size * lean + (6 if i % 2 else -6))[..., None]
        nrm = grid_normals(pos)
        if (nrm[..., 2]).sum() < 0:
            nrm = -nrm
        M.add(pos.reshape(-1, 3), nrm.reshape(-1, 3), region('fan', U * .94 + .03, V * .95 + .035).reshape(-1, 2), grid_faces(5, 5), LACE, 0, 0.5)

    n = 61
    lo, hi = P['ruffle']
    th = np.radians(np.linspace(lo, hi, n))
    c = band_point(th, 1.05)
    out = unit(np.stack([np.sin(th) / RX, np.cos(th) / RY, 0 * th], -1))
    phase = np.linspace(0, P['ruffle_waves'] * 2 * math.pi, n)
    fade = smooth(0, .06, np.linspace(0, 1, n)) * smooth(1, .94, np.linspace(0, 1, n))
    rows = 5
    rowsp = []
    along = np.gradient(c, axis=0)
    along = unit(along)
    for j in range(rows):
        q = j / (rows - 1)
        wave = np.sin(phase) * q ** .7 * 24
        slide = np.cos(phase) * q * 11
        p = c + fwd * (P['band_w'] + q * P['ruffle_w'] * fade)[:, None] + out * ((8 + wave * fade - q * q * 26))[:, None] + along * slide[:, None]
        rowsp.append(p)
    g = np.stack(rowsp)
    nrm = grid_normals(g)
    if (nrm * out[None]).sum() < 0:
        nrm = -nrm
    reps = P['ruffle_reps']
    U = np.linspace(0, reps, n) * .9999
    tri = grid_faces(rows, n)
    V = np.linspace(0, 1, rows)
    uu = np.abs((U + 1) % 2 - 1)
    uv = region('ruff', np.broadcast_to(uu * .98 + .01, (rows, n)), np.broadcast_to(V[:, None] * .97 + .015, (rows, n)))
    M.add(g.reshape(-1, 3), nrm.reshape(-1, 3), uv.reshape(-1, 2), tri, LACE, 0, 0.62)
def placed(local, nrm, origin, yaw, roll, scale, mirror):
    cr, sr, cy, sy = math.cos(roll), math.sin(roll), math.cos(yaw), math.sin(yaw)
    R1 = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    R2 = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    R = R2 @ R1
    p = (local * scale) @ R.T
    n = nrm @ R.T
    p = p + origin
    if mirror:
        p[..., 0] *= -1
        n[..., 0] *= -1
    return p, n


def bow(origin, yaw, scale=1.0, roll=0.0, mirror=False, ribbons=True, knot_loop=False):
    put = lambda p, n: placed(p, n, np.array(origin, float), yaw, roll, scale, mirror)

    def patch(p, nhint=None, tone=.5, sway=0.0, mat=SATIN, uv=None, double=False):
        n = grid_normals(p)
        if nhint is not None and (n * nhint).sum() < 0:
            n = -n
        q, m = put(p.reshape(-1, 3), n.reshape(-1, 3))
        M.add(q, m, np.zeros((len(q), 2)) if uv is None else uv.reshape(-1, 2), grid_faces(*p.shape[:2]), mat, 0, tone, sway)

    for s in (-1, 1):
        for face in (1, -1):
            u = np.linspace(0, 1, 9)
            v = np.linspace(-1, 1, 11)
            U, V = np.meshgrid(u, v)
            half = 26 + 74 * smooth(0, .95, U) - 10 * smooth(.85, 1, U)
            lift = 46 * U ** 1.2
            x = s * (14 + 192 * U * (1 - .10 * np.abs(V) ** 2.2 * U) + 12 * np.cos(V * 2.2) * smooth(.8, 1, U))
            y = V * half + lift - 18 * U
            puff = np.sqrt(np.clip(1 - np.abs(V) ** 2.6, 0, 1)) * (18 + 50 * np.sin(math.pi * np.clip(U * .82 + .08, 0, 1)))
            crease = 11 * np.sin(V * 7.2 + s) * (1 - smooth(.15, .85, U)) + 6 * np.sin(V * 4 + U * 5)
            z = face * (puff + crease * np.sqrt(np.clip(1 - V ** 2, 0, 1))) * (1 - .55 * smooth(.82, 1.0, U)) + 6
            patch(np.stack([x, y, z], -1), np.array([0, 0, face]), .55 if face > 0 else .3)
        u = np.linspace(0, 1, 7)
        v = np.linspace(-1, 1, 7)
        U, V = np.meshgrid(u, v)
        dx, dy = s * .62, -.78
        half = 16 + 48 * U
        x = s * 10 + dx * U * 185 + V * half * .78
        y = -10 + dy * U * 185 + s * V * half * .62 - 14 * V * V * U
        z = -8 + 16 * np.cos(V * 2.6 + .4) * U + 10 * np.sin(V * 5) * (1 - U)
        patch(np.stack([x, y, z], -1), np.array([0, 0, 1]), .42, np.clip(U * 60, 0, None).ravel())
    a = np.linspace(0, 2 * math.pi, 13)
    b = np.linspace(-1, 1, 5)
    A, B = np.meshgrid(a, b)
    rad = 1 - .22 * B ** 2
    knot = np.stack([30 * np.cos(A) * rad, 40 * B, 8 + 34 * np.sin(A) * rad], -1)
    patch(knot, knot - np.array([0, 0, 8]), .6)

    if ribbons:
        rows = 11
        u = np.linspace(0, 1, rows)
        v = np.linspace(-1, 1, 7)
        V, U = np.meshgrid(v, u)
        L = P['ribbon']
        half = 30 + 74 * smooth(0, .9, U)
        x = V * half + 6 * np.sin(U * 4)
        y = -22 - U * L
        z = -20 + 15 * np.cos(V * 3.1 + .5) * (.35 + .65 * U) + 9 * np.sin(U * 5) + P['drape'] * U
        sway = np.clip(U * L, 0, None) * .85
        patch(np.stack([x, y, z], -1), np.array([0, 0, 1]), .45, sway.ravel())
        u2 = np.linspace(0, 1, 3)
        V2, U2 = np.meshgrid(v, u2)
        x = V2 * 107 + 6 * math.sin(4)
        y = -22 - L + 16 - U2 * 74
        z = -17 + 15 * np.cos(V2 * 3.1 + .5) + 9 * math.sin(5) + 4 + P['drape'] * (1 + U2 * .2)
        patch(np.stack([x, y, z], -1), np.array([0, 0, 1]), .6, ((L + U2 * 60) * .85).ravel(), LACE, region('ruff', (V2 + 1) / 2 * .62 + .02, U2 * .93 + .03))


def small_bow(origin, yaw, mirror=False):
    for s, tilt, size in ((1, .55, 1.0), (-1, 2.4, .62)):
        t = np.linspace(0, 1, 15)
        ang = t * 2 * math.pi
        r = 62 * size
        cx = r * (1 - np.cos(ang)) * .92
        cy = r * .62 * np.sin(ang)
        c, si = math.cos(tilt), math.sin(tilt)
        line = np.stack([cx * c - cy * si, cx * si + cy * c, 10 * np.sin(ang * .5)], -1)
        w = np.linspace(-1, 1, 3)
        p = line[:, None] + np.array([.25, .1, 1.0]) * (w * 17)[None, :, None]
        n = grid_normals(p)
        q, m = placed(p.reshape(-1, 3), n.reshape(-1, 3), np.array(origin, float), yaw, 0, 1, mirror)
        M.add(q, m, np.zeros((len(q), 2)), grid_faces(15, 3), SATIN, 0, .6)
    a, b = np.meshgrid(np.linspace(0, 2 * math.pi, 9), np.linspace(0, math.pi, 6))
    p = np.stack([np.cos(a) * np.sin(b) * 22, np.cos(b) * 22, np.sin(a) * np.sin(b) * 22], -1)
    q, m = placed(p.reshape(-1, 3), p.reshape(-1, 3), np.array(origin, float), yaw, 0, 1, mirror)
    M.add(q, m, np.zeros((len(q), 2)), grid_faces(6, 9), SATIN, 0, .55)


head()
hair()
headband()
b = P['bow']
bow(b['at'], math.radians(b['yaw']), b['scale'], math.radians(b['roll']))
c = P['bow2']
bow(c['at'], math.radians(c['yaw']), c['scale'], math.radians(c['roll']), mirror=True)
small_bow(P['small']['at'], math.radians(P['small']['yaw']))
M.done()
from mathutils.bvhtree import BVHTree
from mathutils import Vector

solid = np.concatenate([M.f])
opaque = solid[M.mat[solid[:, 0]] != LACE]
tree = BVHTree.FromPolygons([Vector(p) for p in M.v], opaque.tolist())
rays = 40
g = (1 + 5 ** .5) / 2
i = np.arange(rays) + .5
ph = np.arccos(1 - 2 * i / rays)
th = 2 * math.pi * i / g
sphere = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], -1)
ao = np.ones(len(M.v))
for k, (p, n) in enumerate(zip(M.v, M.n)):
    dirs = unit(sphere + n * 1.02)
    start = p + n * 7
    hit = 0.0
    for d in dirs:
        r = tree.ray_cast(Vector(start), Vector(d), 230)
        if r[0] is not None:
            hit += 1 - r[3] / 230
    ao[k] = 1 - hit / rays
M.ao = np.clip(ao, 0, 1)
S = P['scale']
pos = M.v * S + np.array([0, P['lift'], P['push'] * S])
sway = M.sway * S
q = lambda x, top: np.clip(np.round(x * top), -top, top)
vert = np.zeros(len(pos), dtype=[('p', '<i2', 3), ('mat', 'u1'), ('ao', 'u1'), ('n', 'i1', 3), ('tone', 'u1'), ('uv', '<u2', 2), ('tip', 'u1'), ('sway', 'u1'), ('run', 'i1', 2)])
vert['p'] = q(pos, 32767)
vert['mat'] = M.mat
vert['ao'] = M.ao * 255
vert['n'] = q(M.n, 127)
vert['tone'] = np.clip(M.tone, 0, 1) * 255
vert['uv'] = np.clip(M.uv, 0, 1) * 65535
vert['tip'] = np.clip(M.tip, 0, 1) * 255
vert['sway'] = np.clip(sway, 0, 1) * 255
oct_ = M.run / np.abs(M.run).sum(-1, keepdims=True)
fold = (1 - np.abs(oct_[:, [1, 0]])) * np.where(oct_[:, :2] >= 0, 1, -1)
vert['run'] = q(np.where(oct_[:, 2:] < 0, fold, oct_[:, :2]), 127)
lace = M.mat[M.f[:, 0]] == LACE
depth = M.v[M.f[lace]].mean(1)[:, 2]
parts = sorted((g for g in M.parts if M.mat[g[0, 0]] != LACE), key=lambda g: -M.v[g[:, 0]][:, 2].mean())
order = np.concatenate([*parts, M.f[lace][np.argsort(depth, kind='stable')]])
W, H = ATLAS['w'], ATLAS['h']
at = lambda name: [ATLAS['regions'][name][0] / W, ATLAS['regions'][name][1] / H, ATLAS['regions'][name][2] / W, ATLAS['regions'][name][3] / H]
m, e = FACE['map'], FACE['eyes']
numbers = [m['left'], m['top'], m['F'], m['closed_top']] + at('face') + at('closed') + at('iris')
for one in e:
    numbers += [*one['c'], one['top'], one['bot']]
numbers += [(e[0]['x1'] - e[0]['x0']) / 2, (e[0]['r'] + e[1]['r']) / 2]
numbers += [0] * (32 - len(numbers))
data = struct.pack('<4I', len(vert), len(order) * 3, int((~lace).sum()) * 3, vert.dtype.itemsize) + np.array(numbers, '<f4').tobytes() + vert.tobytes() + order.astype('<u2').tobytes()
open(out_dir + '/buddy.bin', 'wb').write(data)
print('MODEL verts', len(vert), 'tris', len(order), 'bytes', len(data), 'bounds', pos.min(0).round(3), pos.max(0).round(3))

import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
me = bpy.data.meshes.new('NodBuddy')
me.from_pydata([(p[0], -p[2], p[1]) for p in pos.tolist()], [], M.f.tolist())
layer = me.uv_layers.new(name='UV')
flat = M.uv[M.f.ravel()].copy()
flat[:, 1] = 1 - flat[:, 1]
layer.data.foreach_set('uv', flat.ravel())
ob = bpy.data.objects.new('NodBuddy', me)
bpy.context.scene.collection.objects.link(ob)
bpy.ops.wm.save_as_mainfile(filepath=out_dir + '/nod-buddy.blend')
