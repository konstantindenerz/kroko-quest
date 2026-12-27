# Builds every world template: islands, palms, flamingos, skyline, sun, neon signs, rewards, obstacles.
# Usage: Blender -b --factory-startup -P 3d/build_world.py   ->  3d/models/world.glb
# Blender axes: Z up, front is -Y (glTF +Z). Waterline z = 0, island top z = 0.5.
# Each template is one object with one primitive per material; colours are stored per vertex.
import os, sys, math, random, json, struct

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import bpy
import numpy as np
from mathutils import Matrix
from lib import *

OUT = os.path.normpath(os.path.join(HERE, "models", "world.glb"))
TAU = 2 * math.pi

# colours and materials
NIGHT, DEEP, VIOLET, LILAC, MAUVE = map(lin, ("#17123a", "#241b58", "#43318c", "#6d58bd", "#a493dc"))
CREAM, MINT, TEAL, PETROL = map(lin, ("#f1e6d6", "#8fe0d2", "#12a3a8", "#0f5f78"))
SAND, SANDD, ROCK, ROCKL = map(lin, ("#e0bd97", "#a5818c", "#2d2460", "#4d3f8f"))
WOOD, WOODD, STEEL = map(lin, ("#a86f50", "#6b4452", "#b9c3e8"))
ORANGE, GOLD, INK = map(lin, ("#ff8a3d", "#ffcf3f", "#120e2b"))
FP, FL, FD = map(lin, ("#ff7fae", "#ffb7cd", "#e0447f"))  # flamingo: body, light, dark

NEON = dict(
    turquoise="#19e3d6",
    cyan="#38b6ff",
    orange="#ff8a3d",
    gold="#ffc83d",
    pink="#ff4f9a",
    window="#ffb35c",
    pool="#0c9fb4",
    red="#ff3448",
)
SUN = ("#ffd84f", "#ffc842", "#ffb43c", "#ff9c3a", "#ff853f", "#ff6c50", "#ff5575")
TQ, CY, OR, GO, PI, WI, RE = ("neon." + x for x in ("turquoise", "cyan", "orange", "gold", "pink", "window", "red"))
WHITE = (1, 1, 1)
M = {}


def make_materials():
    M.clear()
    M.update(
        matt=material("matt", 0.75),
        gloss=material("gloss", 0.22),
        gold=material("gold", 0.3, 0.35),
        leaf=material("leaf", 0.6),
    )
    for k, h in NEON.items():
        M["neon." + k] = material("neon." + k, 0.5, 0, False, h)
    for i, h in enumerate(SUN):
        M["neon.sun%d" % i] = material("neon.sun%d" % i, 0.5, 0, False, h)
    for k, m in M.items():
        m.use_backface_culling = k != "leaf"


# geometry helpers
def at(x=0, y=0, z=0, rz=0, rx=0, ry=0, s=1):
    sc = Matrix.Diagonal((*(s if hasattr(s, "__len__") else (s, s, s)), 1))
    return (
        Matrix.Translation((x, y, z))
        @ Matrix.Rotation(D(rz), 4, "Z")
        @ Matrix.Rotation(D(rx), 4, "X")
        @ Matrix.Rotation(D(ry), 4, "Y")
        @ sc
    )


def circ(r, n, ph=0.0):
    return [(r * math.cos(TAU * (i + ph) / n), r * math.sin(TAU * (i + ph) / n)) for i in range(n)]


def rect(w, d, r=0.0, seg=3):
    if r <= 0:
        return [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    out = []
    for cx, cy, a in (
        (w / 2 - r, -d / 2 + r, -90),
        (w / 2 - r, d / 2 - r, 0),
        (-w / 2 + r, d / 2 - r, 90),
        (-w / 2 + r, -d / 2 + r, 180),
    ):
        out += [
            (cx + r * math.cos(D(a + 90 * i / seg)), cy + r * math.sin(D(a + 90 * i / seg))) for i in range(seg + 1)
        ]
    return out


def offset(P, d):
    """Move a counter-clockwise outline outwards by d."""
    P = np.array(P, float)
    e = np.roll(P, -1, 0) - P
    e /= np.maximum(np.linalg.norm(e, axis=1), 1e-9)[:, None]
    n = np.stack([e[:, 1], -e[:, 0]], 1)
    m = n + np.roll(n, 1, 0)
    m /= np.maximum((m * n).sum(1), 0.3)[:, None]
    return P + m * d


def arc(r, a0, a1, n, cz=0.0, y=0.0):
    return [
        (r * math.cos(D(a0 + (a1 - a0) * i / n)), y, cz + r * math.sin(D(a0 + (a1 - a0) * i / n))) for i in range(n + 1)
    ]


def disc_band(r, z0, z1, n):
    """Outline of a horizontal slice of a disc, as (x, height)."""
    a0, a1 = math.asin(z0 / r), math.asin(min(1, z1 / r))
    A = np.linspace(a0, a1, n)
    P = [(r * math.cos(a), r * math.sin(a)) for a in A]
    Q = [(-x, z) for x, z in P[::-1]]
    return P + (Q[1:] if z1 >= r else Q)


def spline(P, n):
    """Smooth curve through the points (Catmull-Rom)."""
    P = [np.array(p, float) for p in P]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1 : i + 3]
        for k in range(n):
            t = k / n
            out.append(
                0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)
            )
    return out + [P[-2]]


class Template:
    """Collects the faces of one template, separated by material."""

    def __init__(s, name, base=None):
        s.name, s.parts, s.base = name, {}, base or Matrix()

    def add(s, mat, V, F, col, m=None):
        m = s.base @ (m or Matrix())
        A = np.array(m)
        V = np.asarray(V, float)
        if m.determinant() < 0:
            F = [tuple(f)[::-1] for f in F]
        d = s.parts.setdefault(mat, [[], [], [], 0])
        d[0].append(V @ A[:3, :3].T + A[:3, 3])
        d[1] += [tuple(int(i) + d[3] for i in f) for f in F]
        d[2].append(np.broadcast_to(np.asarray(col, float), (len(V), 3)))
        d[3] += len(V)

    def rings(s, mat, R, cols, m=None, bot=False, top=True, closed=True):
        """Skin over rings of equal length, bottom to top; one colour per ring."""
        n = len(R[0])
        V = np.concatenate([np.asarray(r, float) for r in R])
        C = np.concatenate([np.broadcast_to(np.asarray(c, float), (n, 3)) for c in cols])
        F = []
        for i in range(len(R) - 1):
            for j in range(n if closed else n - 1):
                k = (j + 1) % n
                F.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
        if bot:
            F.append(tuple(range(n))[::-1])
        if top:
            F.append(tuple((len(R) - 1) * n + j for j in range(n)))
        s.add(mat, V, F, C, m)

    def prism(s, mat, P, z0, z1, col, m=None, ch=0.03, top=None, bot=False):
        """Extruded outline with a chamfered upper edge; top = separate colour for the cap."""
        P = np.asarray(P, float)
        r = lambda Q, z: np.c_[Q, np.full(len(Q), z)]
        R = [r(P, z0), r(P, z1 - ch)] + ([r(offset(P, -ch), z1)] if ch else [])
        s.rings(mat, R, [col] * len(R), m, bot, top is None)
        if top is not None:
            s.add(mat, R[-1], [tuple(range(len(P)))], top, m)

    def box(s, mat, w, d, h, col, m=None, ch=0.02, r=0.0, bot=False, top=None):
        s.prism(mat, rect(w, d, r), 0, h, col, m, ch, top, bot)

    def lathe(s, mat, prof, n, col, m=None):
        """Solid of revolution; prof = [(radius, height[, colour])] bottom to top. A colour change is a hard edge."""
        R, C = [], []
        for q in prof:
            c = q[2] if len(q) > 2 else col
            if C and C[-1] is not c:
                R.append(R[-1])
                C.append(c)
            R.append([(x, y, q[1]) for x, y in circ(max(q[0], 1e-4), n)])
            C.append(c)
        s.rings(mat, R, C, m, top=prof[-1][0] > 0.002)

    def grab(s, mat, o, m=None):
        """Take over an object made by lib.py."""
        me = o.data
        c = np.empty(len(me.vertices) * 4, np.float32)
        me.color_attributes["Col"].data.foreach_get("color", c)
        s.add(mat, coords(me), [tuple(f.vertices) for f in me.polygons], c.reshape(-1, 4)[:, :3], m)
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(me)

    def tube(s, mat, pts, r=0.03, col=WHITE, m=None, seg=6, closed=False):
        s.grab(mat, tube("t", pts, r, np.array(col, float), M[mat], seg, closed), m)

    def ball(s, mat, c, r, col=WHITE, m=None, seg=10, rings=7):
        s.grab(mat, ball("b", c, r, col if callable(col) else np.array(col, float), M[mat], seg, rings, (0, 0, 1)), m)

    def sdf(s, mat, fn, lo, hi, h, col, ratio, m=None):
        s.grab(mat, sdfobj("s", fn, lo, hi, h, col, M[mat], ratio), m)

    def done(s, angle=38):
        obs = []
        for k, (V, F, C, n) in s.parts.items():
            o = obj(k, np.concatenate(V), F, np.concatenate(C), M[k])
            o.data.set_sharp_from_angle(angle=D(angle))
            obs.append(o)
        return join(s.name, obs)


# shared props
def palm(t, m, h=3.3, lean=0.7, n=8, seed=1, L=1.45, detail=9):
    rnd = random.Random(seed)
    k = 9
    P = [(lean * (i / k) ** 1.7, 0, h * i / k) for i in range(k + 1)]
    V, C = [], []
    for i, p in enumerate(P):  # collared trunk segments
        r = 0.17 if i == 0 else 0.125 - 0.05 * i / k
        if i:
            V.append([(p[0] + x, y, p[2] - 0.015) for x, y in circ(r + 0.03, 7)])
            C.append(lin("#8d6a72"))
        if i < k:
            V.append([(p[0] + x, y, p[2]) for x, y in circ(r, 7)])
            C.append(lin("#5b4260"))
    t.rings("matt", V, C, m)
    top = np.array(P[-1])
    for j in range(3):
        a = TAU * j / 3 + 0.4
        t.ball("matt", top + np.array([0.12 * math.cos(a), 0.12 * math.sin(a), -0.09]), 0.085, lin("#a8683f"), m, 6, 4)
    dark, mid, tip = lin("#0b6d6c"), lin("#1cb091"), lin("#7ceaa6")
    for f in range(n):
        a = TAU * f / n + rnd.uniform(-0.16, 0.16)
        up = rnd.uniform(0.38, 0.62) if f % 2 else rnd.uniform(0.75, 1.0)
        ln = L * rnd.uniform(0.9, 1.1)
        d, w = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
        sp = lambda u: top + d * ln * (u - 0.12 * u * u) + np.array([0, 0, ln * (up * u - (up + 0.52) * u * u)])
        V, F, C = [], [], []
        for i in range(detail):  # one leaflet pair per step
            u0, u1 = i / detail, (i + 1) / detail
            wd = ln * 0.30 * math.sin(math.pi * min(1, 0.16 + 0.80 * u0)) ** 0.8
            c0, c1 = sp(u0), sp(u1)
            for sg in (1, -1):
                q = sp(min(1.0, u1 + 0.16)) + sg * w * wd - np.array([0, 0, wd * 0.42])
                b = len(V)
                V += [c0, c1, q]
                F.append((b, b + 1, b + 2) if sg > 0 else (b, b + 2, b + 1))
                C += [mix(dark, mid, u0), mix(dark, mid, u1), mix(mid, tip, 0.35 + 0.65 * u0)]
        b = len(V)
        V += [sp(1 - 0.5 / detail) + w * 0.05, sp(1 - 0.5 / detail) - w * 0.05, sp(1.1)]
        F.append((b, b + 1, b + 2))
        C += [mid, mid, tip]
        t.add("leaf", V, F, np.array(C), m)


def shore(seed, R=2.85, amp=0.05, n=44):
    rnd = random.Random(seed)
    ph = [(k, amp * rnd.uniform(0.5, 1) / (k - 1) ** 0.6, rnd.uniform(0, TAU)) for k in (2, 3, 4, 5)]
    out = []
    for i in range(n):
        a = TAU * i / n
        r = R * (1 + sum(q * math.cos(k * a + p) for k, q, p in ph))
        out.append((r * math.cos(a), r * math.sin(a)))
    return np.array(out)


def ground(t, P, neon, top=SAND, edge=SANDD, seed=1):
    """Island base: faceted rock, a lighter ledge, a flat top at 0.5 and a neon line at the waterline."""
    rnd = np.random.default_rng(seed)
    n = len(P)

    def ring(s, z, j=0.0, dz=0.0):
        return np.c_[P * (s + rnd.uniform(-j, j, n))[:, None], z + rnd.uniform(-dz, dz, n)]

    c = ring(0.985, 0.25, 0.02, 0.04)
    t.rings("matt", [ring(1.0, -0.35), ring(1.02, 0.02, 0.022, 0.02), c], [NIGHT, ROCK, ROCKL], top=False)
    d = ring(0.955, 0.40, 0.006, 0.015)
    t.rings("matt", [c, d], [edge * 0.75, edge], top=False)
    e = ring(0.89, 0.5)
    t.rings("matt", [d, e], [edge, top * 0.9], top=False)
    t.add("matt", e, [tuple(range(n))], top)  # own vertices keep the top evenly lit
    t.tube(neon, np.c_[P * 1.055, np.full(n, 0.035)], 0.032, seg=5, closed=True)


def lounger(t, m, col):
    for x in (-0.24, 0.24):
        t.tube("gloss", [(x, -0.6, 0.0), (x, -0.58, 0.2), (x, 0.2, 0.2), (x, 0.62, 0.52)], 0.022, STEEL, m, 5)
        t.tube("gloss", [(x, 0.2, 0.2), (x, 0.3, 0)], 0.02, STEEL, m, 5)
    pr = [(-0.62, 0.235), (0.18, 0.235), (0.64, 0.57)]
    for k in range(5):
        x0 = -0.26 + 0.52 * k / 5
        x1 = x0 + 0.52 / 5
        V = [(x, y, z) for y, z in pr for x in (x0, x1)]
        V += [(x, y + 0.02, z - 0.03) for x, y, z in V]
        F = [(0, 1, 3, 2), (2, 3, 5, 4), (7, 6, 8, 9), (9, 8, 10, 11), (0, 6, 7, 1), (4, 5, 11, 10)]
        t.add("matt", V, F, CREAM if k % 2 else col, m)


def parasol(t, m, c1, c2, h=2.0, r=0.95):
    t.tube("gloss", [(0, 0, 0), (0, 0, h + 0.12)], 0.028, STEEL, m, 6)
    n = 8
    for k in range(n):
        A = (TAU * k / n, TAU * (k + 1) / n)
        p = lambda q, z: [(q * r * math.cos(a), q * r * math.sin(a), z) for a in A]
        V = [(0, 0, h)] + p(0.55, h - 0.13) + p(1, h - 0.36) + p(1, h - 0.47)
        t.add("leaf", V, [(0, 1, 2), (1, 3, 4, 2), (3, 5, 6, 4)], c2 if k % 2 else c1, m)


def surfboard(t, m, col, stripe, L=1.9):
    R, C = [], []
    bend = lambda u: 0.12 * (u - 0.5) ** 2
    for i in range(11):
        u = i / 10
        w = 0.24 * max(0.004, math.sin(math.pi * min(1, 0.04 + 0.96 * u) ** 0.85)) ** 0.62
        R.append(
            [
                (w * math.cos(TAU * j / 10), 0.035 * math.sin(TAU * j / 10) * (w / 0.24) ** 0.5 + bend(u), L * u)
                for j in range(10)
            ]
        )
        C.append(stripe if i in (6, 7) else col)
    t.rings("gloss", R, C, m, bot=True)
    t.tube("gloss", [(0, bend(u) - 0.036, L * u) for u in np.linspace(0.08, 0.92, 6)], 0.012, NIGHT, m, 4)


def bulb(t, m, h):
    t.lathe("matt", [(0.10, 0), (0.10, 0.06), (0.035, 0.1), (0.03, h - 0.1), (0.07, h - 0.06)], 7, DEEP, m)
    t.ball(WI, (0, 0, h + 0.02), 0.10, m=m, seg=8, rings=6)


# island A: juice bar on the beach
def island_a():
    t = Template("island.a")
    ground(t, shore(3), OR, seed=3)
    b = at(0.25, 1.0, 0.5)
    t.prism("matt", rect(3.3, 2.0, 0.25), 0, 0.09, WOODD, b)
    for i in range(10):
        t.box("matt", 3.1, 0.175, 0.02, WOOD * (1 if i % 2 else 0.82), b @ at(0, -0.83 + i * 0.185, 0.09), 0)
    b = b @ at(0, 0, 0.1)
    # counter with rounded corners and ribs
    P = rect(2.5, 0.6, 0.28, 5)
    k = b @ at(0, -0.42, 0)
    t.prism("matt", P, 0, 0.1, NIGHT, k, 0)
    t.prism("matt", offset(P, 0.02), 0.1, 0.86, TEAL, k, 0)
    for i in range(13):
        t.box("matt", 0.07, 0.05, 0.72, MINT, k @ at(-1.0 + i / 6, -0.335, 0.12), 0)
    t.prism("gloss", offset(P, 0.09), 0.9, 0.99, CREAM, k, 0.025, bot=True)
    t.tube(TQ, [(x, y, 0.875) for x, y in offset(P, 0.05)], 0.03, m=k, seg=5, closed=True)
    # back wall with lit shelves, fruit and juice glasses
    w = b @ at(0, 0.78, 0)
    t.box("matt", 2.5, 0.12, 1.95, DEEP, w)
    leaf, melon = lin("#2fae6e"), lin("#2c8f58")

    def fruit(kind, x, z):
        m = w @ at(x, -0.17, z)
        juice = None if isinstance(kind, str) else kind  # a colour means a glass of juice
        if juice is not None:
            t.lathe(
                "gloss", [(0.045, 0), (0.062, 0.17, juice), (0.066, 0.21, CREAM), (0.001, 0.19, CREAM)], 7, juice, m
            )
            t.tube("gloss", [(0, 0, 0.12), (0.05, 0, 0.30)], 0.01, CREAM, m, 3)
        elif kind == "o":  # pair of oranges
            for dx in (-0.075, 0.075):
                t.ball("matt", (dx, 0, 0.075), 0.078, ORANGE, m, 7, 5)
        elif kind == "p":  # pineapple with a leaf crown
            t.lathe("matt", [(0.05, 0), (0.088, 0.06), (0.092, 0.14), (0.06, 0.22)], 7, GOLD, m)
            t.lathe("matt", [(0.035, 0.21), (0.085, 0.30), (0.03, 0.28), (0.045, 0.37), (0.001, 0.40)], 5, leaf, m)
        else:  # melon
            t.ball("matt", (0, 0, 0.115), (0.15, 0.11, 0.115), melon, m, 8, 6)

    for z, row in ((0.90, ("p", "o", ORANGE, GOLD, "m", "o", "p")), (1.40, (GOLD, "m", "o", "p", ORANGE, GOLD, "o"))):
        t.box("matt", 2.2, 0.22, 0.05, CREAM, w @ at(0, -0.15, z - 0.05), 0.01, bot=True)
        t.tube(OR, [(-1.05, -0.075, z + 0.02), (1.05, -0.075, z + 0.02)], 0.022, m=w, seg=5)
        for i, kind in enumerate(row):
            fruit(kind, -0.93 + i * 0.31, z)
    # striped, curved roof
    for x in (-1.45, 1.45):
        t.tube("gloss", [(x, -0.78, 0), (x, -0.78, 2.2)], 0.04, STEEL, b, 6)
        t.tube("gloss", [(x, 0.8, 0), (x, 0.8, 2.4)], 0.04, STEEL, b, 6)
    pr = [(-1.12, 1.98), (-1.10, 2.17), (-0.8, 2.33), (-0.3, 2.47), (0.3, 2.52), (0.95, 2.46)]
    N, e = 12, len(pr) - 1
    q = 2 * len(pr)
    for i in range(N):
        X = [-1.68 + 3.36 * (i + j) / N for j in (0, 1)]
        V = [(x, y, z) for y, z in pr for x in X] + [(x, y + 0.04, z - 0.05) for y, z in pr for x in X]
        F = [(2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2) for j in range(e)] + [
            (q + 2 * j + 1, q + 2 * j, q + 2 * j + 2, q + 2 * j + 3) for j in range(e)
        ]
        F += [(q, q + 1, 1, 0), (q - 2, q - 1, 2 * q - 1, 2 * q - 2)]
        if i == 0:
            F += [(2 * j, 2 * j + 2, q + 2 * j + 2, q + 2 * j) for j in range(e)]
        if i == N - 1:
            F += [(2 * j + 3, 2 * j + 1, q + 2 * j + 1, q + 2 * j + 3) for j in range(e)]
        t.add("matt", V, F, CREAM if i % 2 else TEAL, b)
    t.tube(OR, [(-1.66, -1.15, 1.97), (1.66, -1.15, 1.97)], 0.03, m=b, seg=5)
    # sign: tall juice glass with straw and orange slice
    g = b @ at(0.95, 0.1, 2.5, s=1.15)
    for x in (-0.12, 0.12):
        t.tube("matt", [(x, 0.05, -0.02), (x, 0.05, 0.2)], 0.018, NIGHT, g, 4)
    t.tube(TQ, [(-0.27, 0, 0.92), (-0.19, 0, 0.14), (0.19, 0, 0.14), (0.27, 0, 0.92)], 0.032, m=g)
    t.tube(OR, [(-0.21, 0, 0.66), (-0.1, 0, 0.70), (0, 0, 0.66), (0.1, 0, 0.62), (0.21, 0, 0.66)], 0.028, m=g, seg=5)
    t.tube(OR, [(-0.02, 0, 0.30), (-0.13, 0, 1.12), (-0.30, 0, 1.2)], 0.024, m=g, seg=5)
    t.tube(OR, arc(0.17, 0, 360, 12, 0.98)[:-1], 0.028, m=g @ at(0.30), seg=5, closed=True)
    for a in (30, 90, 150):  # segments of the slice
        c, q = 0.13 * math.cos(D(a)), 0.13 * math.sin(D(a))
        t.tube(OR, [(0.30 - c, 0, 0.98 - q), (0.30 + c, 0, 0.98 + q)], 0.012, m=g, seg=3)
    for x in (-0.73, 0.02, 0.77):  # stools
        t.lathe(
            "gloss",
            [
                (0.17, 0),
                (0.17, 0.03),
                (0.03, 0.06),
                (0.03, 0.56),
                (0.17, 0.6, ORANGE),
                (0.18, 0.66, ORANGE),
                (0.15, 0.69, ORANGE),
            ],
            9,
            STEEL,
            b @ at(x, -1.13, -0.1),
        )
    lounger(t, at(-1.75, -0.55, 0.5, 158), ORANGE)
    parasol(t, at(-2.05, 0.1, 0.5, 10, 7), CREAM, ORANGE)
    surfboard(t, at(2.12, 0.05, 0.42, -18, -9), CREAM, ORANGE)
    surfboard(t, at(2.42, 0.5, 0.42, -32, -10, 4), TEAL, GOLD, 1.75)
    palm(t, at(-1.55, 1.55, 0.45, 150), 3.5, 0.75, 8, 4)
    palm(t, at(1.95, 1.75, 0.45, 30), 2.7, 0.45, 7, 9, 1.2, 8)
    return t.done()


# island B: art deco pavilion
def island_b():
    t = Template("island.b")
    ground(t, shore(11, amp=0.02), TQ, lin("#cbbfe0"), lin("#8877b8"), 11)
    t.prism("matt", circ(2.3, 40), 0.5, 0.56, MAUVE, ch=0.02, top=lin("#e6dcea"))
    for k in range(9):  # fan inlay on the terrace
        a0, a1 = D(180 + 20 * k + 3), D(180 + 20 * k + 17)
        V = [(r * math.cos(a), -0.55 + r * math.sin(a), 0.568) for r, a in ((0.5, a0), (1.5, a0), (1.5, a1), (0.5, a1))]
        t.add("matt", V, [(0, 1, 2, 3)], TEAL if k % 2 else LILAC)
    b = at(0, 1.05, 0.56)
    t.prism("matt", rect(4.0, 1.75, 0.8, 6), 0, 0.12, MAUVE, b)
    P1 = rect(3.6, 1.4, 0.68, 6)
    t.prism("matt", P1, 0.12, 1.3, CREAM, b, 0)
    # window band with mullions
    t.prism(WI, offset(P1, 0.012), 0.55, 1.02, WHITE, b, 0)
    posts = [(x, y) for x, y in offset(P1, 0.03) if y < 0.55] + [
        (s * 0.95 + dx, -0.73) for s in (1, -1) for dx in (-0.3, 0, 0.3)
    ]
    for x, y in posts:
        t.box("matt", 0.05, 0.05, 0.55, DEEP, b @ at(x, y, 0.52), 0)
    for z in (0.5, 1.02):
        t.prism("matt", offset(P1, 0.05), z, z + 0.05, TEAL, b, 0, bot=True)
    t.prism("matt", offset(P1, 0.2), 1.3, 1.42, MINT, b, 0.03, bot=True)
    t.tube(TQ, [(x, y, 1.27) for x, y in offset(P1, 0.17)], 0.03, m=b, seg=5, closed=True)
    P2 = rect(2.5, 1.05, 0.5, 5)
    t.prism("matt", P2, 1.42, 2.15, CREAM, b, 0)
    t.prism("matt", offset(P2, 0.16), 2.15, 2.26, MINT, b, 0.03, bot=True)
    t.tube(PI, [(x, y, 2.12) for x, y in offset(P2, 0.13)], 0.028, m=b, seg=5, closed=True)
    for x in (-0.85, 0.85):  # portholes
        t.prism("matt", circ(0.2, 14), 0, 0.03, TEAL, b @ at(x, -0.515, 1.79, 0, 90), 0)
        t.prism(WI, circ(0.145, 14), 0, 0.04, WHITE, b @ at(x, -0.515, 1.79, 0, 90), 0)
    # stepped centre tower
    for w, d, h, y, col in (
        (1.0, 0.5, 2.75, -0.62, MINT),
        (0.66, 0.56, 3.15, -0.64, CREAM),
        (0.34, 0.62, 3.6, -0.66, TEAL),
    ):
        t.box("matt", w, d, h, col, b @ at(0, y + d * 0.25, 0.12), 0.04)
    f = b @ at(0, -0.835, 0)
    t.tube(GO, [(0, 0, 1.55), (0, 0, 3.55)], 0.038, m=f)
    for s in (1, -1):
        t.tube(TQ, [(s * 0.25, 0.06, 1.55), (s * 0.25, 0.06, 3.1)], 0.026, m=f, seg=5)
        t.tube(TQ, [(s * 0.42, 0.105, 1.55), (s * 0.42, 0.105, 2.7)], 0.026, m=f, seg=5)
    # entrance
    e = b @ at(0, -0.86, 0.12)
    door = lambda w, h: [(-w, 0), (w, 0)] + [(w * math.cos(D(a)), h + w * math.sin(D(a))) for a in range(0, 181, 20)]
    t.prism("matt", door(0.34, 0.8), 0, 0.06, DEEP, e @ at(0, 0.04, 0, 0, 90), 0)
    t.prism(WI, door(0.22, 0.78), 0, 0.075, WHITE, e @ at(0, 0.04, 0, 0, 90), 0)
    t.prism("matt", rect(1.35, 0.75, 0.3, 4), 1.3, 1.42, TEAL, e @ at(0, -0.2, -0.05), 0.02, bot=True)
    for s in (1, -1):
        t.lathe(
            "matt",
            [(0.09, 0), (0.09, 0.06), (0.055, 0.08), (0.055, 1.2), (0.09, 1.25)],
            9,
            CREAM,
            e @ at(s * 0.5, -0.38, -0.05),
        )
    for i in range(2):
        t.box("matt", 1.5 - i * 0.3, 0.3, 0.06, MAUVE, e @ at(0, -0.55 + i * 0.16, -0.12 + i * 0.06), 0.01)
    for x in (-1.75, 1.75):  # planters
        t.lathe("matt", [(0.2, 0), (0.27, 0.3), (0.23, 0.3)], 9, TEAL, at(x, -0.10, 0.56))
        t.ball("matt", (x, -0.10, 1.02), 0.27, lambda a: mix(lin("#28b389"), lin("#0a5f62"), a / 150), None, 9, 6)
    palm(t, at(-2.2, 0.75, 0.45, 170), 3.0, 0.3, 8, 21, 1.15, 8)
    palm(t, at(2.2, 0.75, 0.45, 10), 3.0, 0.3, 8, 25, 1.15, 8)
    return t.done()


# island C: pool with diving tower
def island_c():
    t = Template("island.c")
    ground(t, shore(23, amp=0.035), CY, lin("#9fb4dc"), lin("#6276b4"), 23)
    n = 40  # kidney shape
    A = [TAU * i / n for i in range(n)]
    K = np.array(
        [
            (1.62 * math.cos(a) * (1 + 0.10 * math.sin(a)) + 0.35, 0.95 * math.sin(a) - 0.18 * math.cos(2 * a) + 0.55)
            for a in A
        ]
    )
    IN, O = offset(K, 0.2), offset(K, 0.42)
    for i in range(n):  # tile border
        j = (i + 1) % n
        t.add("matt", [(*p, 0.506) for p in (IN[i], O[i], O[j], IN[j])], [(0, 1, 2, 3)], CREAM if i % 2 else TEAL)
    r = lambda P, z: np.c_[P, np.full(n, z)]
    t.rings(
        "gloss",
        [r(IN, 0.5), r(IN, 0.60), r(offset(K, 0.16), 0.64), r(offset(K, 0.03), 0.64), r(K, 0.60), r(K, 0.5)],
        [CREAM] * 6,
        top=False,
    )
    t.add("neon.pool", r(K, 0.57), [tuple(range(n))], WHITE)
    for q, (cx, cy, s) in enumerate(
        ((0.0, 0.75, 0.55), (0.95, 0.5, 0.42), (0.35, 0.1, 0.5), (1.2, 1.0, 0.3), (-0.6, 0.4, 0.33))
    ):  # light ripples
        t.tube(
            TQ, [(cx + s * u, cy + 0.055 * math.sin(u * 7 + q), 0.585) for u in np.linspace(-0.6, 0.6, 7)], 0.014, seg=3
        )
    t.tube(CY, r(offset(K, 0.215), 0.575), 0.024, seg=5, closed=True)
    # glass-brick screen behind the pool
    for k in range(11):
        a = D(42 + k * 9.6)
        m = at(0.1 + 2.32 * math.cos(a), 0.02 + 2.32 * math.sin(a), 0.5, math.degrees(a) + 90)
        for z in range(3):
            q = (k + z) % 3
            t.box(CY if q == 0 else "gloss", 0.355, 0.1, 0.29, (WHITE, PETROL, TEAL)[q], m @ at(0, 0, 0.02 + z * 0.31))
        t.box("matt", 0.41, 0.17, 0.07, CREAM, m @ at(0, 0, 0.95), 0.015, bot=True)
    # diving tower: curved pylon, two boards, ladder
    s = at(-1.62, 0.95, 0.5, -14)
    t.prism("matt", rect(0.9, 1.0, 0.25, 4), 0, 0.12, LILAC, s)
    t.prism(
        "matt",
        [(-0.36, 0), (0.36, 0), (0.2, 0.9), (0.16, 2.0), (0.3, 2.52), (-0.3, 2.52), (-0.24, 1.2)],
        0,
        0.3,
        CREAM,
        s @ at(0, 0.15, 0.1, 0, 90),
        0,
        bot=True,
    )
    t.tube(OR, [(0.38, -0.17, 0.15), (0.215, -0.17, 1.0), (0.175, -0.17, 2.1), (0.3, -0.17, 2.6)], 0.026, m=s, seg=5)
    for z, L in ((1.28, 1.35), (2.62, 1.75)):
        t.box("matt", L, 0.5, 0.07, TEAL, s @ at(L / 2 - 0.32, 0, z), 0.02, 0.06, bot=True)
        t.tube(OR, [(L - 0.30, -0.24, z + 0.035), (L - 0.30, 0.24, z + 0.035)], 0.032, m=s)
        for y in (-0.23, 0.23):
            t.tube(
                "gloss",
                [
                    (-0.3, y, z + 0.05),
                    (-0.3, y, z + 0.55),
                    (0.3, y, z + 0.55),
                    (0.42, y, z + 0.42),
                    (0.42, y, z + 0.05),
                ],
                0.02,
                STEEL,
                s,
                5,
            )
    for y in (-0.16, 0.16):
        t.tube("gloss", [(-0.42, y, 0.1), (-0.42, y, 2.66)], 0.022, STEEL, s, 5)
    for i in range(8):
        t.tube("gloss", [(-0.42, -0.16, 0.35 + i * 0.3), (-0.42, 0.16, 0.35 + i * 0.3)], 0.016, STEEL, s, 4)
    for y in (0.2, 0.5):  # pool ladder
        t.tube(
            "gloss",
            [(1.82, y, 0.58), (1.82, y, 0.95), (1.9, y, 1.05), (2.05, y, 1.05), (2.12, y, 0.95), (2.12, y, 0.55)],
            0.022,
            STEEL,
            seg=5,
        )
    R = 14  # float ring
    for i in range(R):
        V = [
            [
                (
                    math.cos(q) * (0.27 + 0.095 * math.cos(TAU * j / 7)),
                    math.sin(q) * (0.27 + 0.095 * math.cos(TAU * j / 7)),
                    0.095 * math.sin(TAU * j / 7),
                )
                for j in range(7)
            ]
            for q in (TAU * (i + 1) / R, TAU * i / R)
        ]
        t.rings("gloss", V, [ORANGE if i % 4 < 2 else CREAM] * 2, at(0.75, 0.55, 0.62, 0, 5), top=False)
    lounger(t, at(1.35, -1.1, 0.5, 205), TEAL)
    lounger(t, at(2.15, -0.55, 0.5, 215), TEAL)
    parasol(t, at(1.95, -1.15, 0.5, 0, 6), CREAM, TEAL, 1.85, 0.8)
    palm(t, at(1.9, 1.55, 0.45, 40), 3.3, 0.55, 8, 31, 1.35)
    palm(t, at(-2.3, -0.2, 0.45, 190), 2.3, 0.3, 7, 33, 1.0, 7)
    return t.done()


# island D: lighthouse and pier
def rock(t, m, r, h, seed, n=9):
    rnd = np.random.default_rng(seed)
    R = []
    for q, z in ((1.05, 0), (0.95, 0.35), (0.72, 0.75), (0.4, 1.0)):
        k = rnd.uniform(0.85, 1.15, n)
        R.append(
            [
                (x * k[i], y * k[i], h * z + (rnd.uniform(-0.06, 0.06) if z else 0))
                for i, (x, y) in enumerate(circ(r * q, n))
            ]
        )
    t.rings("matt", R, [ROCK, ROCK, ROCKL, LILAC], m)


def island_d():
    t = Template("island.d")
    ground(t, shore(37, 2.7, 0.06), GO, lin("#7f74b0"), lin("#5a4c96"), 37)
    for x, y, z, r, h, seed, n in (
        (1.0, 1.1, 0.4, 1.55, 0.75, 5, 12),
        (2.15, 0.1, 0.2, 0.6, 0.75, 6, 9),
        (-0.6, 2.05, 0.3, 0.75, 0.65, 8, 9),
        (2.35, -0.85, -0.1, 0.42, 0.5, 12, 7),
    ):
        rock(t, at(x, y, z), r, h, seed, n)
    b = at(1.0, 1.15, 1.05)
    rad = lambda z: 0.62 - 0.075 * z
    pr = [(0.82, 0, MAUVE), (0.82, 0.16, MAUVE), (0.72, 0.2, MAUVE)]
    for i in range(5):
        z0, z1, c = 0.2 + i * 0.56, 0.76 + i * 0.56, PETROL if i % 2 else CREAM
        pr += [(rad(z0), z0, c), (rad(z1), z1, c)]
    t.lathe("matt", pr, 18, CREAM, b)
    t.lathe("matt", [(0.42, 2.95), (0.66, 3.05), (0.66, 3.13), (0.3, 3.13)], 18, MAUVE, b)
    t.tube(GO, [(x, y, 3.03) for x, y in circ(0.665, 18)], 0.025, m=b, seg=5, closed=True)
    t.lathe(GO, [(0.27, 3.13), (0.27, 3.62)], 10, WHITE, b)
    for x, y in circ(0.33, 6):
        t.tube("matt", [(x, y, 3.1), (x, y, 3.66)], 0.02, NIGHT, b, 4)
    t.lathe(
        "matt",
        [(0.3, 3.62), (0.46, 3.62), (0.42, 3.7), (0.26, 3.9), (0.05, 4.02), (0.03, 4.25), (0.001, 4.27)],
        14,
        TEAL,
        b,
    )
    for x, y in circ(0.6, 12):
        t.tube("gloss", [(x, y, 3.12), (x, y, 3.36)], 0.012, STEEL, b, 4)
    t.tube("gloss", [(x, y, 3.36) for x, y in circ(0.6, 18)], 0.016, STEEL, b, 4, True)
    for z, a in ((1.05, -105), (1.95, -75), (2.5, -110)):  # lit windows
        m = b @ at(0, 0, z, a + 90) @ at(0, -rad(z) + 0.03, 0, 0, 90)
        t.prism("matt", rect(0.24, 0.36, 0.11, 3), 0, 0.05, NIGHT, m, 0)
        t.prism(WI, rect(0.15, 0.27, 0.07, 3), 0, 0.062, WHITE, m, 0)
    m = b @ at(0, -0.6, 0.1)
    t.box("matt", 0.5, 0.3, 0.82, TEAL, m, 0.04)
    t.box(WI, 0.3, 0.33, 0.66, WHITE, m, 0)
    for i in range(6):  # steps over the rock
        t.box(
            "matt",
            0.75,
            0.28,
            0.16,
            MAUVE if i % 2 else LILAC,
            at(0.92 - i * 0.05, 0.28 - i * 0.2, 0.95 - i * 0.1),
            0.015,
        )
    # pier towards the front left
    p = at(-1.0, 0.1, 0.5, 196)
    for i in range(13):
        t.box("matt", 0.185, 1.0, 0.06, WOOD * (1, 0.85, 0.93)[i % 3], p @ at(0.1 + i * 0.2, 0, 0.07), 0.01, bot=True)
    for y in (-0.4, 0.4):
        t.box("matt", 2.6, 0.09, 0.1, WOODD, p @ at(1.3, y, -0.03), 0, bot=True)
        for x in (0.25, 1.25, 2.5):
            t.lathe(
                "matt", [(0.075, -0.85), (0.075, 0.32), (0.06, 0.36), (0.03, 0.36)], 7, WOODD, p @ at(x, y * 1.28, 0)
            )
        t.tube(
            "matt",
            spline(
                [
                    (0.25, y * 1.28, 0.3),
                    (0.75, y * 1.28, 0.19),
                    (1.25, y * 1.28, 0.3),
                    (1.88, y * 1.28, 0.17),
                    (2.5, y * 1.28, 0.3),
                ],
                3,
            ),
            0.018,
            CREAM,
            p,
            4,
        )
    t.tube(TQ, [(0.0, -0.52, 0.05), (2.62, -0.52, 0.05), (2.62, 0.52, 0.05), (0.0, 0.52, 0.05)], 0.026, m=p, seg=5)
    for y in (-0.51, 0.51):
        bulb(t, p @ at(2.5, y, 0.34), 0.5)
    for x, y in ((-0.95, 0.95), (-1.35, 1.15)):  # barrels
        t.lathe(
            "matt",
            [
                (0.17, 0, WOODD),
                (0.2, 0.12, WOODD),
                (0.215, 0.2, GOLD),
                (0.215, 0.28, GOLD),
                (0.2, 0.38, WOODD),
                (0.17, 0.5, WOODD),
                (0.14, 0.5, WOOD),
                (0.0, 0.5, WOOD),
            ],
            10,
            WOOD,
            at(x, y, 0.5),
        )
    t.box("matt", 0.42, 0.42, 0.42, WOOD, at(-1.0, 1.42, 0.5, 20), 0.03, top=WOOD * 1.15)
    palm(t, at(-1.75, 1.15, 0.4, 165), 3.0, 0.6, 8, 41, 1.25, 8)
    return t.done()


# finale: arena with neon arch
LETTERS = {  # strokes on a 0.7 x 1 grid
    "K": [[(0, 0), (0, 1)], [(0.6, 1), (0, 0.45)], [(0.18, 0.6), (0.62, 0)]],
    "R": [[(0, 0), (0, 1), (0.42, 1), (0.6, 0.88), (0.6, 0.62), (0.42, 0.5), (0, 0.5)], [(0.3, 0.5), (0.62, 0)]],
    "O": [[(0.31 + 0.31 * math.cos(TAU * i / 14), 0.5 + 0.5 * math.sin(TAU * i / 14)) for i in range(15)]],
}


def island_finale():
    t = Template("island.finale")
    ground(t, np.array(circ(2.95, 48)), GO, lin("#54429c"), lin("#3c2d80"), 51)
    t.prism("gloss", circ(2.3, 48), 0.5, 0.54, DEEP, ch=0.015, top=NIGHT)
    for k in range(24):  # inlaid floor
        for q, (r0, r1) in enumerate(((0.55, 1.3), (1.3, 2.05))):
            if (k + q) % 2:
                continue
            a = [TAU * (k + u) / 24 for u in (0, 0.5, 1)]
            V = [(r1 * math.cos(x), r1 * math.sin(x), 0.546) for x in a] + [
                (r0 * math.cos(x), r0 * math.sin(x), 0.546) for x in a[::-1]
            ]
            t.add("gloss", V, [tuple(range(6))], VIOLET)
    t.tube(TQ, [(x, y, 0.555) for x, y in circ(2.17, 48)], 0.026, seg=5, closed=True)
    t.tube(OR, [(x, y, 0.55) for x, y in circ(0.5, 24)], 0.02, seg=5, closed=True)
    for a0 in (-28, 150):  # stands on both sides
        A = [D(a0 + 58 * i / 9) for i in range(10)]
        for q in range(3):
            r0, r1, z = 2.25 + q * 0.16, (2.41, 2.57, 2.78)[q], 0.72 + q * 0.2
            P = [(r1 * math.cos(a), r1 * math.sin(a)) for a in A] + [
                (r0 * math.cos(a), r0 * math.sin(a)) for a in A[::-1]
            ]
            t.prism("matt", P, 0.5, z, (VIOLET, LILAC, MAUVE)[q], ch=0.02)
        t.tube(CY, [(2.68 * math.cos(a), 2.68 * math.sin(a), 1.135) for a in A], 0.024, seg=5)
    # arch with a striped half sun
    y = 1.55
    t.prism("matt", rect(5.0, 0.9, 0.2), 0.5, 0.74, VIOLET, at(0, y + 0.1, 0))
    t.prism("matt", rect(4.5, 0.75, 0.15), 0.74, 0.9, LILAC, at(0, y + 0.1, 0))
    m = at(0, y, 0.9)
    n = 24
    for r0, r1, d, c in ((1.93, 2.12, 0.34, DEEP), (1.66, 1.93, 0.24, VIOLET)):
        V = [
            (r * math.cos(math.pi * i / n), yy, r * math.sin(math.pi * i / n) * 1.12)
            for i in range(n + 1)
            for r, yy in ((r0, -d / 2), (r1, -d / 2), (r1, d / 2), (r0, d / 2))
        ]
        F = [
            (i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + (j + 1) % 4 + 4, i * 4 + j + 4) for i in range(n) for j in range(4)
        ]
        t.add("matt", V, F, c, m)
    el = lambda r, yy: [(r * math.cos(D(a)), yy, r * math.sin(D(a)) * 1.12) for a in np.linspace(0, 180, 27)]
    t.tube(GO, el(2.03, -0.19), 0.045, m=m)
    t.tube(OR, el(1.84, -0.15), 0.04, m=m)
    t.tube(PI, el(1.71, -0.14), 0.03, m=m)
    for k, (z0, z1) in zip((4, 4, 3, 1, 1), ((0.0, 0.12), (0.2, 0.36), (0.45, 0.66), (0.76, 1.03), (1.03, 1.5))):
        t.prism("neon.sun%d" % k, disc_band(1.5, z0, z1, 7), 0, 0.05, WHITE, m @ at(0, 0.02, 0.03, 0, 90), 0)
    # sign on top of the arch
    q = m @ at(-1.0, -0.06, 2.46, s=0.5)
    t.box("matt", 2.3, 0.1, 0.06, NIGHT, m @ at(0, 0, 2.36), 0.01, bot=True)
    for i, ch in enumerate("KROKO"):
        for st in LETTERS[ch]:
            loop = st[0] == st[-1]
            P = [(x + i * 0.845, 0, z) for x, z in (st[:-1] if loop else st)]
            t.tube(TQ, P, 0.055, m=q, seg=5, closed=loop)
    for s in (1, -1):  # stepped pylons with beacons
        q = at(s * 2.33, 1.12, 0.5)
        for w, h, c in ((0.62, 0.9, VIOLET), (0.46, 1.75, LILAC), (0.28, 2.35, MAUVE)):
            t.box("matt", w, w, h, c, q, 0.04)
        for x in (-0.16, 0, 0.16):
            t.tube(CY, [(x, -0.248, 0.98), (x, -0.248, 1.66)], 0.02, m=q, seg=5)
        t.lathe(GO, [(0.09, 2.35), (0.15, 2.45), (0.15, 2.6), (0.05, 2.75), (0.001, 2.76)], 8, WHITE, q)
    return t.done()


def palms():
    t = Template("palm.a")
    palm(t, None, 3.4, 0.75, 9, 2)
    t.done()
    t = Template("palm.b")
    palm(t, None, 2.5, -0.55, 8, 6, 1.25, 8)
    palm(t, at(0.12, 0.1, 0, 35), 1.75, 0.45, 7, 7, 1.0, 7)
    t.done()


# flamingos
NECK_UP = [(0, -0.24, 1.40), (0, -0.44, 1.52), (0, -0.44, 1.76), (0, -0.26, 1.95), (0, -0.24, 2.16), (0, -0.40, 2.27)]
NECK_DOWN = [(0, -0.24, 1.38), (0, -0.46, 1.44), (0, -0.64, 1.28), (0, -0.66, 1.0), (0, -0.60, 0.74), (0, -0.68, 0.54)]
CLASSIC = dict(body=FP, light=FL, dark=FD, leg=FD, beak=CREAM)


def flamingo(t, m, neck, head, up=False, C=CLASSIC):
    """neck: points from body to head; head: downward angle of the beak; up: one leg raised."""
    N = spline(neck, 4)
    H = np.array(neck[-1], float)

    def body(p):
        d = smin(ell(p, (0, 0.04, 1.32), (0.205, 0.36, 0.215)), ell(p, (0, 0.36, 1.30), (0.09, 0.2, 0.08)), 0.12)
        for i in range(len(N) - 1):
            r = 0.062 - 0.02 * i / len(N) + 0.05 * max(0, 1 - i / 3)
            d = smin(d, cap(p, N[i], N[i + 1], r, r - 0.002), 0.05 if i < 3 else 0.008)
        return smin(d, ell(p, H, (0.068, 0.095, 0.07)), 0.03)

    def col(p):
        c = mix(np.tile(C["body"], (len(p), 1)), C["dark"], np.clip((p[:, 1] - 0.15) / 0.35, 0, 0.8))
        return mix(c, C["light"], np.clip((1.24 - p[:, 2]) * 5, 0, 0.6) * (np.abs(p[:, 1]) < 0.4) * (p[:, 2] > 1.0))

    lo = np.minimum(np.min(N, 0) - 0.13, (-0.26, 0, 1.05))
    hi = np.maximum(np.max(N, 0) + 0.13, (0.26, 0.6, 1.6))
    t.sdf("matt", body, lo, hi, 0.026, col, 0.13, m)
    for s in (1, -1):  # wings: three staggered feathers per side
        for k, (z, L, c) in enumerate(((1.37, 0.42, C["light"]), (1.32, 0.52, C["body"]), (1.27, 0.60, C["dark"]))):
            V = []
            for u in np.linspace(0, 1, 6):
                w = 0.10 * math.sin(math.pi * min(1, 0.12 + u * 0.86)) ** 0.7
                x = s * (0.212 + 0.035 * math.sin(math.pi * min(1, u * 1.1)) - 0.10 * u * u + 0.012 * (2 - k))
                V += [
                    (x - 0.012 * s, -0.18 + L * u, z - 0.05 * u + w),
                    (x + 0.018 * s, -0.18 + L * u, z - 0.05 * u),
                    (x - 0.012 * s, -0.18 + L * u, z - 0.05 * u - w),
                ]
            F = [(a, a + 3, a + 4, a + 1)[::s] for i in range(5) for a in (i * 3, i * 3 + 1)]
            t.add("leaf", V, F, c, m)
    # bent beak with a dark tip
    d, dn = (np.array([0, -math.cos(D(a)), -math.sin(D(a))]) for a in (head, head + 62))
    a = H + d * 0.06
    b = a + d * 0.10
    c = b + dn * 0.10
    t.tube("gloss", [a, b, b + (dn + d) * 0.02], [0.045, 0.038, 0.034], C["beak"], m, 7)
    t.tube("gloss", [b + (dn + d) * 0.015, c - dn * 0.03, c], [0.036, 0.026, 0.006], INK, m, 7)
    for s in (1, -1):
        t.ball("gloss", H + np.array([s * 0.06, -0.025, 0.018]), 0.016, INK, m, 6, 4)
    leg = C["leg"]
    legs = [[(0.07, 0.03, 1.16), (0.07, 0.07, 0.60), (0.07, 0.02, 0.03)]]
    if up:
        t.tube(
            "matt", [(-0.07, 0.05, 1.16), (-0.07, -0.16, 0.80), (-0.05, 0.22, 0.72)], [0.028, 0.024, 0.016], leg, m, 6
        )
        t.ball("matt", (-0.07, -0.16, 0.80), 0.03, leg, m, 6, 4)
        t.add(
            "matt",
            [(-0.05, 0.2, 0.735), (-0.10, 0.34, 0.66), (0, 0.34, 0.66), (-0.05, 0.24, 0.70)],
            [(0, 1, 2), (0, 3, 1), (0, 2, 3), (1, 3, 2)],
            leg,
            m,
        )
    else:
        legs.append([(-0.07, 0.03, 1.16), (-0.07, 0.10, 0.60), (-0.07, 0.08, 0.03)])
    for P in legs:
        t.tube("matt", P, [0.028, 0.024, 0.017], leg, m, 6)
        t.ball("matt", P[1], 0.032, leg, m, 6, 4)
        x, y, _ = P[2]
        t.add(
            "matt",
            [
                (x, y + 0.03, 0.035),
                (x - 0.075, y - 0.15, 0),
                (x, y - 0.18, 0.005),
                (x + 0.075, y - 0.15, 0),
                (x, y + 0.04, 0),
            ],
            [(0, 1, 2), (0, 2, 3), (0, 4, 1), (0, 3, 4)],
            leg,
            m,
        )


def flamingos():
    t = Template("flamingo.a")
    flamingo(t, None, NECK_UP, 18, True)
    t.done(60)
    t = Template("flamingo.b")
    flamingo(t, None, NECK_DOWN, 55)
    t.done(60)
    # pool float: tyre, neck and head
    t = Template("flamingo.float")
    n = 20
    R = [
        [
            (
                math.cos(a) * (0.62 + 0.22 * math.cos(q)),
                math.sin(a) * (0.62 + 0.22 * math.cos(q)),
                0.2 + 0.2 * math.sin(q),
            )
            for q in (TAU * j / 9 for j in range(9))
        ]
        for a in (TAU * i / n for i in range(n))
    ]
    for i in range(n):
        t.rings("gloss", [R[(i + 1) % n], R[i]], [CREAM if i % 10 in (4, 5) else FP] * 2, top=False)
    N = spline(
        [(0, -0.66, 0.22), (0, -0.86, 0.55), (0, -0.80, 0.92), (0, -0.62, 1.18), (0, -0.70, 1.42), (0, -0.92, 1.42)], 5
    )
    k = len(N)
    t.tube("gloss", N, [0.17 - 0.07 * min(1, i / (k * 0.6)) for i in range(k)], FP, None, 10)
    H = np.array([0, -0.90, 1.43])
    t.ball("gloss", H, (0.135, 0.17, 0.135), FP, None, 12, 8)
    t.tube(
        "gloss",
        [H + (0, -0.12, -0.01), H + (0, -0.27, -0.05), H + (0, -0.31, -0.08)],
        [0.09, 0.075, 0.065],
        CREAM,
        None,
        9,
    )
    t.tube(
        "gloss",
        [H + (0, -0.295, -0.065), H + (0, -0.35, -0.17), H + (0, -0.33, -0.24)],
        [0.069, 0.05, 0.015],
        INK,
        None,
        9,
    )
    for s in (1, -1):
        t.ball("gloss", H + (s * 0.118, -0.05, 0.035), 0.03, INK, None, 7, 5)
        t.ball("gloss", (s * 0.80, 0.14, 0.42), (0.07, 0.30, 0.17), FL, None, 9, 6)
    t.ball("gloss", (0, 0.82, 0.45), (0.16, 0.10, 0.19), FL, None, 9, 6)
    t.done(60)


def flamingo_neon():
    t = Template("flamingo.neon")
    body = [
        (0, -0.26, 1.40),
        (0, -0.02, 1.56),
        (0, 0.24, 1.50),
        (0, 0.62, 1.26),
        (0, 0.30, 1.13),
        (0, -0.02, 1.09),
        (0, -0.24, 1.24),
    ]
    beak = [(0, -0.40, 2.33), (0, -0.53, 2.27), (0, -0.60, 2.12), (0, -0.51, 2.17), (0, -0.42, 2.19)]
    t.tube(
        PI,
        spline(
            [body[-1], (0, -0.43, 1.40), (0, -0.52, 1.60), (0, -0.42, 1.84), (0, -0.28, 2.0), (0, -0.27, 2.2), beak[0]],
            5,
        ),
        0.03,
    )
    t.tube(PI, spline(body, 6) + [np.array(body[-1])], 0.03)
    t.tube(PI, spline([(0, -0.10, 1.36), (0, 0.12, 1.42), (0, 0.40, 1.27), (0, 0.10, 1.22)], 5), 0.024)
    t.tube(OR, beak, 0.024)
    t.tube(OR, [(0, 0.04, 1.08), (0, 0.08, 0.60), (0, 0.03, 0.06), (0, -0.16, 0.04)], 0.024)
    t.tube(OR, [(0, -0.06, 1.08), (0, -0.24, 0.78), (0, 0.14, 0.70)], 0.024)
    t.tube("matt", [(0, 0.1, 0.02), (0, 0.1, 1.1)], 0.02, NIGHT)
    t.prism("matt", rect(0.5, 0.7, 0.12), 0, 0.06, VIOLET, at(0, 0.02, 0))
    t.done(60)


# horizon
def skyline():
    """40 wide, fronts face the viewer; windows are single glowing quads."""
    t = Template("skyline")
    rnd = random.Random(8)
    far, near = lin("#2a2168"), lin("#1a1446")

    def windows(m, w, h, y, cols, rows, mat, p):
        a, b = w / cols * 0.30, h / rows * 0.27
        for i in range(cols):
            for j in range(rows):
                if rnd.random() < p:
                    x, z = -w / 2 + w * (i + 0.5) / cols, h * (j + 0.5) / rows
                    t.add(
                        mat,
                        [(x - a, y, z - b), (x + a, y, z - b), (x + a, y, z + b), (x - a, y, z + b)],
                        [(0, 1, 2, 3)],
                        WHITE,
                        m,
                    )

    def tower(x, w, h, kind, neon):
        m = at(x, 0, 0)
        col, top, d = near, near * 1.9, 1.2

        def lit(z, ww, hh, yy, p=0.42):
            windows(
                m @ at(0, 0, z),
                ww * 0.84,
                hh * 0.9,
                yy,
                max(2, round(ww / 0.42)),
                max(2, round(hh / 0.55)),
                WI if rnd.random() < 0.75 else CY,
                p,
            )

        def block(P, z0, z1, dy=0):
            t.rings("matt", [[(px, py + dy, z) for px, py in P] for z in (z0, z1)], [col, top], m)

        if kind == "step":
            for a, b0, b1 in ((1, 0, 0.62), (0.7, 0.62, 0.86), (0.4, 0.86, 1)):
                block(rect(w * a, d * a), h * b0, h * b1)
                lit(h * b0, w * a, h * (b1 - b0), -d * a / 2 - 0.01)
                t.tube(neon, [(-w * a / 2, -d * a / 2, h * b1), (w * a / 2, -d * a / 2, h * b1)], 0.035, m=m, seg=4)
            t.tube("matt", [(0, 0, h), (0, 0, h * 1.16)], 0.04, top, m, 4)
            t.ball(OR, (0, 0, h * 1.17), 0.08, m=m, seg=6, rings=4)
        elif kind == "fin":
            block(rect(w, d), 0, h * 0.8)
            lit(0, w, h * 0.8, -d / 2 - 0.01)
            for k, a in enumerate((0.62, 0.4, 0.16)):
                block(rect(w * a, d), h * 0.3, h * (0.88 + 0.08 * k), -0.1 * (k + 1))
            t.tube(neon, [(0, -d / 2 - 0.34, h * 0.36), (0, -d / 2 - 0.34, h * 1.02)], 0.05, m=m, seg=4)
        elif kind == "round":
            P = rect(w, d, 0.5, 4)
            block(P, 0, h)
            q = int(h / 0.8) + 1
            for j in range(1, q):
                z = h * j / q
                t.prism("matt", offset(P, 0.1), z, z + 0.1, top, m, 0, bot=True)
                if j % 2:
                    t.tube(neon, [(-w / 2 + 0.3, -d / 2 - 0.1, z), (w / 2 - 0.3, -d / 2 - 0.1, z)], 0.03, m=m, seg=4)
            lit(0, w * 0.7, h, -d / 2 - 0.01, 0.5)
        elif kind == "slant":
            V = [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, -d / 2, h * 0.8), (-w / 2, -d / 2, h)]
            V += [(a, -b, c) for a, b, c in V]
            t.add(
                "matt",
                V,
                [(0, 1, 2, 3), (1, 5, 6, 2), (4, 0, 3, 7), (3, 2, 6, 7), (5, 4, 7, 6)],
                np.array([col, col, top, top] * 2),
                m,
            )
            lit(0, w, h * 0.78, -d / 2 - 0.01)
            t.tube(neon, [(-w / 2, -d / 2, h), (w / 2, -d / 2, h * 0.8), (w / 2, -d / 2, 0)], 0.035, m=m, seg=4)
        else:
            block(rect(w, d), 0, h)
            lit(0, w, h, -d / 2 - 0.01)

    kinds, neons = ["step", "round", "fin", "slant", "box"], [CY, TQ, OR, CY, TQ, GO]
    x, i = -19.6, 0
    while x < 18:  # front row, taller towards the centre
        w = rnd.uniform(1.6, 2.7)
        h = 2.0 + 4.6 * math.exp(-(((x + w / 2) / 9.5) ** 2)) * rnd.uniform(0.65, 1.15) + rnd.uniform(0, 0.8)
        tower(x + w / 2, w, h, kinds[(i * 2 + i // 5) % 5], neons[i % 6])
        x += w + rnd.uniform(0.05, 0.5)
        i += 1
    x = -18.5
    while x < 17:  # back row
        w = rnd.uniform(1.3, 2.2)
        h = 3.2 + 5.8 * math.exp(-(((x + w / 2) / 8) ** 2)) * rnd.uniform(0.7, 1.15)
        m = at(x + w / 2, 1.6, 0)
        for a, b0, b1 in ((1, 0, 0.8), (0.6, 0.8, 1)):
            t.rings("matt", [[(px, py, z) for px, py in rect(w * a, 1)] for z in (h * b0, h * b1)], [far, far * 1.7], m)
        windows(m @ at(0, 0, h * 0.3), w * 0.8, h * 0.48, -0.51, 4, 6, WI, 0.22)
        x += w + rnd.uniform(0.5, 1.7)
    t.done()


def sun():
    """Disc of diameter 10 with gaps that widen towards the bottom."""
    t = Template("sun")
    R = 5.0
    for k, z0, z1 in (
        (0, 3.3, 5.0),
        (1, 2.32, 3.24),
        (2, 1.32, 2.2),
        (3, 0.36, 1.14),
        (4, -0.56, 0.12),
        (4, -1.44, -0.86),
        (5, -2.26, -1.8),
        (5, -3.02, -2.68),
        (6, -3.7, -3.46),
        (6, -4.38, -4.22),
    ):
        P = disc_band(R, z0, z1, 10)
        t.add("neon.sun%d" % k, [(x, 0, 4.38 + z) for x, z in P], [tuple(range(len(P)))], WHITE)
    t.done()


# neon signs and lamp
def neon_arch():
    """Gate, about 5 wide and 4.4 high, to ride through along z."""
    t = Template("neon.arch")
    for s in (1, -1):
        for w, h, c in ((0.8, 0.28, VIOLET), (0.62, 0.55, LILAC), (0.46, 0.8, MAUVE)):
            t.box("matt", w, w, h, c, at(s * 2.35), 0.03)
    path = lambda r, y: [(r, y, 0.7), (r, y, 1.4)] + arc(r, 0, 180, 24, 1.95, y) + [(-r, y, 1.4), (-r, y, 0.7)]
    t.tube("matt", path(2.35, 0), 0.12, NIGHT)
    for y in (-0.13, 0.13):
        t.tube(TQ, path(2.35, y), 0.045)
    for y in (-0.06, 0.06):
        t.tube(OR, path(2.2, y), 0.04)
    t.done()


def neon_palm():
    t = Template("neon.palm")
    t.prism("matt", rect(0.9, 0.4, 0.1), 0, 0.14, VIOLET)
    t.tube("matt", [(0, 0.06, 0.1), (0, 0.06, 1.8)], 0.03, NIGHT)
    tr = spline([(-0.12, 0, 0.52), (0.02, 0, 0.95), (0.06, 0, 1.4), (0.0, 0, 1.85)], 4)
    t.tube(OR, tr, 0.035)
    t.tube(OR, [(p[0] + 0.14 - 0.05 * i / len(tr), 0, p[2]) for i, p in enumerate(tr)], 0.035)
    U = np.linspace(0, 1, 8)
    for a, L, drop in ((8, 0.85, 0.75), (48, 0.8, 0.5), (90, 0.5, 0.02), (132, 0.8, 0.5), (172, 0.85, 0.75)):
        P = [
            (0.05 + math.cos(D(a)) * L * u, 0, 1.9 + math.sin(D(a)) * L * u * 0.8 + 0.22 * u - drop * u * u) for u in U
        ]
        b = [0.17 * math.sin(math.pi * u) for u in U]
        Q = [(p[0] + q, 0, p[2]) if a == 90 else (p[0], 0, p[2] - q) for p, q in zip(P, b)]
        t.tube(TQ, P + Q[1:-1][::-1], 0.03, closed=True)
    for z, w in ((0.42, 0.62), (0.28, 0.42)):
        t.tube(
            CY,
            [(-w, 0, z - 0.02), (-w * 0.5, 0, z + 0.03), (0, 0, z - 0.02), (w * 0.5, 0, z + 0.03), (w, 0, z - 0.02)],
            0.024,
            seg=5,
        )
    t.done()


def neon_wave():
    t = Template("neon.wave")
    t.prism("matt", rect(1.7, 0.4, 0.1), 0, 0.14, VIOLET)
    for x in (-0.6, 0.6):
        t.tube("matt", [(x, 0.06, 0.1), (x, 0.06, 0.45)], 0.035, NIGHT, seg=5)
    P = spline(
        [
            (-1.15, 0.42),
            (-0.6, 0.50),
            (-0.15, 0.85),
            (0.25, 1.22),
            (0.68, 1.20),
            (0.86, 0.92),
            (0.70, 0.70),
            (0.48, 0.78),
            (0.52, 0.95),
        ],
        5,
    )
    crest = lambda s, o: [(p[0] * s + o, 0, 0.4 + (p[1] - 0.42) * s) for p in P]
    t.tube(CY, crest(1.0, 0), 0.042)
    t.tube(TQ, crest(0.66, -0.12), 0.034)
    t.tube(CY, [(-1.15, 0, 0.40), (-0.4, 0, 0.36), (0.4, 0, 0.40), (1.1, 0, 0.36)], 0.036)
    t.done()


def lamp():
    t = Template("lamp")
    t.lathe(
        "matt",
        [
            (0.24, 0),
            (0.24, 0.08),
            (0.17, 0.12),
            (0.17, 0.3),
            (0.12, 0.36),
            (0.055, 0.42),
            (0.045, 2.0),
            (0.10, 2.06),
            (0.10, 2.12),
        ],
        9,
        VIOLET,
    )
    t.ball(WI, (0, 0, 2.32), 0.23, seg=12, rings=8)
    for z in (2.24, 2.4):
        t.lathe("matt", [(0.225, z - 0.015), (0.255, z - 0.015), (0.255, z + 0.015), (0.225, z + 0.015)], 12, NIGHT)
    t.lathe("matt", [(0.13, 2.5), (0.13, 2.55), (0.03, 2.6), (0.001, 2.72)], 9, VIOLET)
    t.tube(TQ, [(x, y, 0.33) for x, y in circ(0.155, 12)], 0.018, seg=5, closed=True)
    t.done()


# rewards
def chest():
    W, DP, H = 1.5, 0.95, 0.62
    t = Template("chest")
    t.box("matt", W, DP, H - 0.06, PETROL, at(0, 0, 0.06), 0, bot=True)
    t.box("gold", W + 0.05, DP + 0.05, 0.07, GOLD, at(0, 0, H - 0.05), 0.015, bot=True)
    t.box(GO, W - 0.16, DP - 0.16, 0.012, WHITE, at(0, 0, H + 0.02), 0)  # glowing filling
    rnd = random.Random(2)
    for i in range(20):
        m = at(
            rnd.uniform(-0.55, 0.55),
            rnd.uniform(-0.28, 0.28),
            H + 0.025 + rnd.uniform(0, 0.05),
            rnd.uniform(0, 360),
            rnd.uniform(-28, 28),
            rnd.uniform(-28, 28),
        )
        t.prism("gold", circ(0.1, 9), 0, 0.025, GOLD, m, 0, bot=True)
    for s in (1, -1):
        t.box("gold", 0.13, DP + 0.06, H - 0.02, GOLD, at(s * W * 0.485), 0.015, bot=True)
        t.tube(TQ, [(s * 0.22, -DP / 2 - 0.015, 0.33), (s * 0.60, -DP / 2 - 0.015, 0.33)], 0.022, seg=5)
    t.box("gold", W + 0.04, DP + 0.04, 0.09, GOLD, None, 0.015, bot=True)
    base = t.done()
    # lid: origin at the hinge on the upper back edge
    t = Template("chest.lid", at(0, -DP / 2, 0))

    def shell(mat, w, r, x, col):
        n = 8
        P = [(-r * math.cos(math.pi * i / n), r * 0.78 * math.sin(math.pi * i / n)) for i in range(n + 1)]
        V = [(x - w / 2, a, z) for a, z in P] + [(x + w / 2, a, z) for a, z in P]
        k = n + 1
        t.add(
            mat,
            V,
            [(i, i + k, i + k + 1, i + 1) for i in range(n)]
            + [tuple(range(k)), tuple(range(k, 2 * k))[::-1], (0, n, k + n, k)],
            col,
        )

    shell("matt", W, DP / 2, 0, TEAL)
    for s in (1, -1):
        shell("gold", 0.13, DP / 2 + 0.035, s * W * 0.485, GOLD)
    t.box("gold", W + 0.05, DP + 0.05, 0.06, GOLD, None, 0.015, bot=True)
    t.box("gold", 0.3, 0.07, 0.3, GOLD, at(0, -DP / 2 - 0.03, -0.17), 0.02, bot=True)
    t.prism(TQ, circ(0.06, 10), 0, 0.02, WHITE, at(0, -DP / 2 - 0.06, -0.02, 0, 90), 0)
    for q in (62, 100):
        y, z = -math.cos(D(q)) * (DP / 2 + 0.004), math.sin(D(q)) * (DP / 2 * 0.78 + 0.004)
        t.tube(TQ, [(-W / 2 + 0.11, y, z), (W / 2 - 0.11, y, z)], 0.02, seg=5)
    lid = t.done()
    lid.parent = base
    lid.location = (0, DP / 2, H + 0.02)


def trophy():
    t = Template("trophy")
    t.prism("matt", circ(0.42, 8, 0.5), 0, 0.16, DEEP)
    t.prism("matt", circ(0.33, 8, 0.5), 0.16, 0.36, VIOLET)
    t.tube(TQ, [(x, y, 0.175) for x, y in circ(0.375, 8, 0.5)], 0.02, seg=5, closed=True)
    t.lathe(
        "gold",
        [
            (0.24, 0.36),
            (0.24, 0.41),
            (0.12, 0.46),
            (0.06, 0.56),
            (0.06, 0.64),
            (0.11, 0.68),
            (0.06, 0.72),
            (0.09, 0.78),
            (0.24, 0.90),
            (0.35, 1.08),
            (0.40, 1.30),
            (0.415, 1.5),
            (0.45, 1.53),
            (0.45, 1.57),
            (0.38, 1.57),
            (0.36, 1.35),
            (0.2, 1.1),
            (0.001, 1.02),
        ],
        20,
        GOLD,
    )
    for s in (1, -1):
        t.tube(
            "gold",
            spline(
                [
                    (s * 0.39, 0, 1.46),
                    (s * 0.62, 0, 1.46),
                    (s * 0.66, 0, 1.24),
                    (s * 0.52, 0, 1.06),
                    (s * 0.30, 0, 1.0),
                ],
                4,
            ),
            0.035,
            GOLD,
            seg=7,
        )
    star = [
        ((0.072 if i % 2 else 0.17) * math.sin(-TAU * i / 10), (0.072 if i % 2 else 0.17) * math.cos(TAU * i / 10))
        for i in range(10)
    ]
    t.prism(OR, star, 0, 0.03, WHITE, at(0, -0.385, 1.27, 0, 82), 0)
    t.done()


def coin():
    t = Template("coin")
    R = 0.36
    m = at(0, 0, R + 0.02, 0, 90)
    prof = [
        (R - 0.07, -0.028),
        (R - 0.05, -0.05),
        (R, -0.05),
        (R + 0.02, -0.02),
        (R + 0.02, 0.02),
        (R, 0.05),
        (R - 0.05, 0.05),
        (R - 0.07, 0.028),
    ]
    t.rings("gold", [[(x * r, y * r, z) for x, y in circ(1, 24)] for r, z in prof], [GOLD] * 8, m, bot=True)
    for f in (0, 180):  # striped sun on both faces
        for z0, z1 in ((-0.13, -0.09), (-0.05, 0.0), (0.04, 0.2)):
            t.prism(GO, disc_band(0.2, z0, z1, 5), 0.02, 0.042, WHITE, m @ at(ry=f), 0)
    t.done()


# on the water
def boat():
    """Low speedboat, 3.6 long, bow towards the viewer."""
    t = Template("boat")
    st = np.linspace(0, 1, 11)  # 0 stern, 1 bow
    n = len(st)
    Y = lambda u: 1.6 - 3.4 * u
    hw = lambda u: 0.62 * (1 - max(0, (u - 0.35) / 0.65) ** 2.1) + 0.012
    dk = lambda u: 0.46 + 0.14 * u * u
    keel = lambda u: -0.12 + 0.52 * max(0, (u - 0.55) / 0.45) ** 2.2
    at_h = lambda u, a, b: (hw(u) * a, Y(u), keel(u) + (dk(u) - keel(u)) * b)
    L = [np.array([at_h(u, a, b) for u in st]) for a, b in ((0, 0), (0.72, 0.32), (0.95, 0.62), (1, 0.80), (1, 1))]
    for s in (1, -1):
        for q, c in enumerate((NIGHT, PETROL, CREAM, CREAM)):
            a, b = L[q] * (s, 1, 1), L[q + 1] * (s, 1, 1)
            t.rings("gloss", [b, a] if s > 0 else [a, b], [c] * 2, top=False, closed=False)
    back = [r[0] for r in L]
    t.add("gloss", back + [p * (-1, 1, 1) for p in back[1:][::-1]], [tuple(range(9))], PETROL)
    E, W = L[4], L[4] * (-1, 1, 1)  # deck edge
    quad = lambda mat, P, c, flip=False: t.add(mat, P, [(3, 2, 1, 0) if flip else (0, 1, 2, 3)], c)
    for i in [0] + list(range(3, n - 1)):
        quad("gloss", [W[i], E[i], E[i + 1], W[i + 1]], CREAM, True)
    k = (0.78, 1, 1)
    low = np.array([0, 0, 0.28])
    for i in (1, 2):  # cockpit sides
        for s, S in ((1, E), (-1, W)):
            quad("gloss", [S[i], S[i + 1], S[i + 1] * k, S[i] * k], CREAM, s > 0)
            quad("matt", [S[i] * k, S[i + 1] * k, S[i + 1] * k - low, S[i] * k - low], DEEP, s > 0)
    za, y0, y1 = dk(st[1]) - 0.28, Y(st[1]), Y(st[3])
    x = hw(st[1]) * 0.78
    quad("matt", [(-x, y1, za), (x, y1, za), (x, y0, za), (-x, y0, za)], NIGHT)
    quad("matt", [(-x, y1, za), (x, y1, za), (x, y1, dk(st[3])), (-x, y1, dk(st[3]))], DEEP, True)
    quad("matt", [(-x, y0, za), (x, y0, za), (x, y0, dk(st[1])), (-x, y0, dk(st[1]))], DEEP)
    for x in (-0.24, 0.24):  # seats
        t.box("matt", 0.36, 0.3, 0.22, ORANGE, at(x, y0 - 0.22, za), 0.04)
        t.box("matt", 0.36, 0.1, 0.46, ORANGE, at(x, y0 - 0.07, za), 0.04)
    V = [
        (-0.5, y1 + 0.12, 0.47),
        (-0.3, y1 - 0.22, 0.48),
        (0.3, y1 - 0.22, 0.48),
        (0.5, y1 + 0.12, 0.47),
        (-0.42, y1 + 0.24, 0.70),
        (-0.24, y1 - 0.02, 0.73),
        (0.24, y1 - 0.02, 0.73),
        (0.42, y1 + 0.24, 0.70),
    ]
    t.add("leaf", V, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)], lin("#2f7fb8"))  # windscreen
    for s in (1, -1):
        t.tube(TQ, [at_h(u, s * 1.02, 0.80) for u in st[:-1]], 0.022, seg=5)
        t.tube(OR, [(s * hw(u) * 0.3, Y(u), dk(u) + 0.008) for u in st[4:-1]], 0.016, seg=4)
    t.box("matt", 0.3, 0.28, 0.5, DEEP, at(0, 1.72, 0.22), 0.06, bot=True)
    t.box("matt", 0.12, 0.14, 0.5, NIGHT, at(0, 1.74, -0.22), 0, bot=True)
    t.done()


def car():
    """White wedge sports car, own design: pop-up lights, slatted rear window, light band, turquoise underglow."""
    t = Template("car")
    W, SHADE, BLACK, GLASS = lin("#f6f4f8"), lin("#c9c6dc"), lin("#15122c"), lin("#141c48")
    FY, RY, FR, RR = -1.22, 1.20, 0.29, 0.315  # axles and wheel radii
    curve = lambda P: (lambda y: float(np.interp(y, *zip(*P))))
    top = curve(
        [(-2.0, 0.45), (-1.9, 0.50), (-1.22, 0.675), (-0.7, 0.73), (0.4, 0.80), (1.2, 0.85), (1.85, 0.86), (2.0, 0.83)]
    )
    half = curve(
        [(-2.0, 0.74), (-1.88, 0.84), (-1.22, 0.92), (-0.5, 0.90), (0.3, 0.91), (1.2, 0.97), (1.8, 0.95), (2.0, 0.90)]
    )
    # stations along the body, denser over the wheel arches
    arches = []
    for c, r in ((FY, FR), (RY, RR)):
        R = r + 0.045
        e = math.sqrt(R * R - (r - 0.2) ** 2)
        arches.append((c, r, R, [c - e * math.cos(math.pi * i / 10) for i in range(11)]))
    Y = sorted([-2.0, -1.88, -0.6, -0.2, 0.25, 0.6, 1.72, 1.9, 2.0] + arches[0][3] + arches[1][3])

    def low(y):
        for c, r, R, A in arches:
            if abs(y - c) < A[-1] - c + 1e-6:
                return max(0.2, r + math.sqrt(max(0, R * R - (y - c) ** 2)))
        return 0.2 + 0.05 * max(0, abs(y) - 1.6) / 0.4

    crease = lambda y: max(low(y) + 0.02, 0.47 + 0.035 * y)
    # skin per side: sill, crease, shoulder, deck, centre line
    prof = [
        lambda y: (half(y) - 0.05, low(y)),
        lambda y: (half(y), crease(y)),
        lambda y: (half(y) - 0.08, top(y)),
        lambda y: (half(y) * 0.55, top(y) + 0.025),
        lambda y: (0, top(y) + 0.035),
    ]
    L = [np.array([(f(y)[0], y, f(y)[1]) for y in Y]) for f in prof]
    for s in (1, -1):
        for a, b in zip(L, L[1:]):
            a, b = a * (s, 1, 1), b * (s, 1, 1)
            t.rings("gloss", [a, b] if s > 0 else [b, a], [W] * 2, top=False, closed=False)
        for c, r, R, A in arches:  # wheel wells
            out = np.array([(s * (half(y) - 0.05), y, low(y)) for y in A])
            inn = out * (0, 1, 1) + (s * 0.6, 0, 0)
            t.rings("matt", [inn, out] if s > 0 else [out, inn], [BLACK] * 2, top=False, closed=False)
    n = len(Y)
    for k, f in ((0, 1), (n - 1, -1)):  # nose and tail panels
        P = [p[k] for p in L]
        t.add("gloss", [q * (-1, 1, 1) for q in P[:-1]] + P[::-1], [tuple(range(9))[::-f]], SHADE)
    t.box("matt", 1.2, 3.86, 0.22, BLACK, at(0, 0, 0.16), 0, bot=True)
    t.box("matt", 1.2, 3.4, 0.38, BLACK, at(0, 0.15, 0.17), 0)
    t.box("matt", 1.66, 1.55, 0.2, BLACK, at(0, -0.02, 0.19), 0, bot=True)
    # cabin: dark glass body, white roof, pillars and rear buttresses
    lo = [(-0.72, -0.72, 0.71), (0.72, -0.72, 0.71), (0.76, 0.50, 0.80), (-0.76, 0.50, 0.80)]
    hi = [(-0.52, 0.02, 1.10), (0.52, 0.02, 1.10), (0.54, 0.50, 1.115), (-0.54, 0.50, 1.115)]
    back = [(0.60, 1.42, 0.885), (-0.60, 1.42, 0.885)]
    t.add("gloss", lo + hi + back, [(0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7), (7, 6, 8, 9)], GLASS)
    t.prism(
        "gloss", [(-0.54, -0.02), (0.54, -0.02), (0.565, 0.54), (-0.565, 0.54)], 1.095, 1.135, W, None, 0.015, bot=True
    )
    for s in (1, -1):
        t.tube("gloss", [(s * 0.725, -0.74, 0.71), (s * 0.535, 0.01, 1.11)], 0.026, W, None, 5)
        t.tube("gloss", [(s * 0.77, 0.44, 0.79), (s * 0.55, 0.44, 1.11)], 0.03, W, None, 5)
        P = [(s * 0.77, 0.46, 0.79), (s * 0.555, 0.46, 1.115), (s * 0.60, 1.50, 0.88), (s * 0.80, 1.50, 0.84)]
        Q = [(s * 0.47, 0.52, 1.115), (s * 0.50, 1.50, 0.88)]
        t.add("gloss", P + Q, [(0, 1, 2, 3)[::-s], (1, 4, 5, 2)[::-s]], W)
        t.box("gloss", 0.16, 0.1, 0.08, W, at(s * 0.84, -0.45, 0.80), 0.02, bot=True)  # mirror
        # side intake with slanted fins, door gap
        x = lambda y, z: s * (half(y) - 0.08 * max(0, (z - crease(y)) / (top(y) - crease(y))) + 0.004)
        P = [(0.30, 0.52), (0.70, 0.52), (0.74, 0.70), (0.46, 0.70)]
        t.add("matt", [(x(y, z), y, z) for y, z in P], [(0, 1, 2, 3)[::s]], BLACK)
        for k in range(3):
            y = 0.43 + k * 0.12
            t.tube(
                "gloss",
                [(x(y - 0.05, 0.53) + s * 0.01, y - 0.05, 0.53), (x(y + 0.06, 0.69) + s * 0.01, y + 0.06, 0.69)],
                0.013,
                W,
                None,
                4,
            )
        for G in ([(-0.52, 0.24), (-0.52, 0.46), (-0.60, 0.72)], [(0.22, 0.24), (0.22, 0.47), (0.28, 0.78)]):
            t.tube(
                "matt", [((x(y, z) if z > 0.45 else s * (half(y) - 0.02)), y, z) for y, z in G], 0.007, BLACK, None, 3
            )
        # pop-up headlights
        h = at(s * 0.52, -1.60, top(-1.60) - 0.01)
        t.box("gloss", 0.36, 0.26, 0.15, W, h, 0.02)
        t.box("matt", 0.33, 0.02, 0.12, BLACK, h @ at(0, -0.132, 0.015), 0, bot=True)
        t.box(WI, 0.28, 0.02, 0.08, WHITE, h @ at(0, -0.142, 0.035), 0, bot=True)
        t.box(OR, 0.2, 0.02, 0.045, WHITE, at(s * 0.56, -2.005, 0.345), 0, bot=True)  # indicator
        for k in range(3):  # bonnet vents
            y = -1.15 + k * 0.09
            t.box("matt", 0.3, 0.035, 0.012, BLACK, at(s * 0.34, y, top(y) + 0.022), 0)
    t.box("matt", 0.8, 0.02, 0.09, BLACK, at(0, -2.003, 0.30), 0, bot=True)  # air inlet
    t.box("matt", 1.5, 0.16, 0.05, BLACK, at(0, -1.96, 0.19), 0.01, bot=True)
    for k in range(5):  # slats over the rear window
        u = (k + 0.5) / 5
        t.box("matt", 0.92, 0.13, 0.022, BLACK, at(0, 0.56 + 0.86 * u, 1.115 - 0.225 * u, 0, -4), 0, bot=True)
    # tail: dark panel, light band behind two bars, diffuser
    t.box("matt", 1.62, 0.03, 0.26, BLACK, at(0, 2.0, 0.49), 0, bot=True)
    t.box(RE, 1.5, 0.03, 0.09, WHITE, at(0, 2.012, 0.61), 0, bot=True)
    for x in (-0.36, 0.36):
        t.box("matt", 0.03, 0.03, 0.11, BLACK, at(x, 2.022, 0.60), 0, bot=True)
    t.box("matt", 1.3, 0.2, 0.16, BLACK, at(0, 1.93, 0.17), 0.02, bot=True)
    for x in (-0.3, 0.3):
        t.box("matt", 0.05, 0.22, 0.18, SHADE, at(x, 1.95, 0.15), 0, bot=True)
    for s in (1, -1):
        t.box("gloss", 0.05, 0.16, 0.2, W, at(s * 0.7, 1.76, 0.84), 0.01)  # rear wing
    t.box("gloss", 1.66, 0.30, 0.04, W, at(0, 1.80, 1.03, 0, 5), 0.012, bot=True)
    t.tube(TQ, [(x, y, 0.165) for x, y in rect(1.62, 3.82, 0.16, 2)], 0.02, seg=5, closed=True)
    body = t.done(30)
    for name, s, y, r in (("fl", 1, FY, FR), ("fr", -1, FY, FR), ("bl", 1, RY, RR), ("br", -1, RY, RR)):
        w = Template("car.wheel." + name)
        m = at(ry=90 * s)
        k = r / 0.29
        w.lathe(
            "matt",
            [
                (0.17, -0.12),
                (0.27 * k, -0.12),
                (0.29 * k, -0.09),
                (0.29 * k, 0.09),
                (0.27 * k, 0.12),
                (0.21 * k, 0.12),
                (0.205 * k, 0.105, STEEL),
                (0.18 * k, 0.10, STEEL),
                (0.175 * k, 0.045, DEEP),
                (0.001, 0.045, DEEP),
            ],
            14,
            BLACK,
            m,
        )
        for i in range(5):
            w.box("gloss", 0.055, 0.165 * k, 0.035, STEEL, m @ at(0, 0, 0.05, 72 * i) @ at(0, 0.1 * k, 0), 0.01)
        w.lathe("gloss", [(0.05, 0.05), (0.045, 0.095), (0.001, 0.10)], 8, STEEL, m)
        o = w.done()
        o.parent = body
        o.location = (s * (half(y) - 0.13), y, r)


def buoy():
    t = Template("buoy")
    t.lathe(
        "matt",
        [
            (0.2, -0.25, NIGHT),
            (0.44, -0.05, NIGHT),
            (0.46, 0.12, ORANGE),
            (0.40, 0.26, ORANGE),
            (0.30, 0.30, CREAM),
            (0.23, 0.62, CREAM),
            (0.17, 0.90, ORANGE),
            (0.14, 1.05, ORANGE),
            (0.08, 1.1, NIGHT),
            (0.08, 1.16, NIGHT),
        ],
        14,
        ORANGE,
    )
    t.tube(TQ, [(x, y, 0.30) for x, y in circ(0.36, 14)], 0.032, seg=5, closed=True)
    t.ball(GO, (0, 0, 1.26), 0.12, seg=9, rings=6)
    for x, y in circ(0.13, 4):
        t.tube("matt", [(x * 0.6, y * 0.6, 1.12), (x, y, 1.26), (x * 0.2, y * 0.2, 1.42)], 0.014, NIGHT, seg=4)
    t.done()


def crate():
    t = Template("crate")
    f = 0.45
    t.box("matt", 0.9, 0.9, 0.9, DEEP, at(0, 0, 0.05), 0, bot=True)
    for x in (-f, f):
        for y in (-f, f):
            t.box("matt", 0.15, 0.15, 1, LILAC, at(x, y), 0.02, bot=True)
    for z in (0, 0.87):
        for q in (-f, f):
            t.box("matt", 0.88, 0.125, 0.13, VIOLET, at(0, q, z), 0.015, bot=True)
            t.box("matt", 0.125, 0.88, 0.13, VIOLET, at(q, 0, z), 0.015, bot=True)
    for a in (0, 90, 180, 270):
        m = at(0, 0, 0.5, a)
        t.box("matt", 0.11, 0.06, 1.02, VIOLET, m @ at(0, -f, 0, 0, 0, 45) @ at(0, 0, -0.51), 0, bot=True)
        t.tube(
            OR,
            [(x, -f - 0.035, z) for x, z in ((-0.36, -0.36), (0.36, -0.36), (0.36, 0.36), (-0.36, 0.36))],
            0.018,
            m=m,
            seg=4,
            closed=True,
        )
    t.box("matt", 0.74, 0.74, 0.02, VIOLET, at(0, 0, 0.94), 0)
    t.done()


def ramp():
    """Jump ramp, 2 wide and 2.6 long: low edge at the front (+z in glTF), high edge at the back."""
    t = Template("ramp")
    n, L, W = 8, 2.6, 2.0
    z = lambda u: 0.02 + 0.85 * u**1.6
    y = lambda u: -L / 2 + L * u
    U = np.linspace(0, 1, n + 1)
    V = [(x, y(u), z(u)) for u in U for x in (-W / 2, W / 2)]
    t.add(
        "gloss",
        V,
        [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)],
        np.repeat([mix(DEEP, VIOLET, u) for u in U], 2, 0),
    )
    for s in (1, -1):
        P = [(s * W / 2, y(u), z(u)) for u in U] + [(s * W / 2, y(1), -0.2), (s * W / 2, y(0), -0.2)]
        t.add("matt", P, [tuple(range(len(P)))[::-s]], LILAC)
        t.tube(TQ, [(s * W / 2, y(u), z(u) + 0.02) for u in U], 0.038)
    t.add(
        "matt",
        [(-W / 2, y(1), -0.2), (W / 2, y(1), -0.2), (W / 2, y(1), z(1)), (-W / 2, y(1), z(1))],
        [(3, 2, 1, 0)],
        VIOLET,
    )
    t.tube(TQ, [(-W / 2, y(1), z(1) + 0.02), (W / 2, y(1), z(1) + 0.02)], 0.038)
    for u0 in (0.22, 0.45, 0.68):  # chevrons
        for s in (1, -1):
            V = [
                (x, y(u), z(u) + 0.018)
                for x, u in ((0, u0 + 0.13), (0, u0 + 0.06), (s * 0.55, u0 - 0.06), (s * 0.55, u0 + 0.01))
            ]
            t.add(GO, V, [(0, 1, 2, 3)[::s]], WHITE)
    t.done()


BUILDERS = (
    island_a,
    island_b,
    island_c,
    island_d,
    island_finale,
    palms,
    flamingos,
    flamingo_neon,
    car,
    skyline,
    sun,
    neon_arch,
    neon_palm,
    neon_wave,
    lamp,
    chest,
    trophy,
    boat,
    buoy,
    crate,
    coin,
    ramp,
)


def strip_generator(path):
    """Drop the exporter note from the GLB header chunk."""
    b = open(path, "rb").read()
    n = struct.unpack_from("<I", b, 12)[0]
    g = json.loads(b[20 : 20 + n])
    g["asset"] = {"version": "2.0"}
    j = json.dumps(g, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    rest = b[20 + n :]
    with open(path, "wb") as f:
        f.write(struct.pack("<4sIIII", b"glTF", 2, 20 + len(j) + len(rest), len(j), 0x4E4F534A) + j + rest)


def main():
    reset()
    make_materials()
    for fn in BUILDERS:
        fn()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    export(OUT)
    strip_generator(OUT)
    for o in sorted(bpy.data.objects, key=lambda o: o.name):
        print(
            "WORLD %-16s %5d triangles, %2d materials, size %s"
            % (
                o.name,
                sum(len(p.vertices) - 2 for p in o.data.polygons),
                len(o.data.materials),
                " x ".join("%.2f" % v for v in o.dimensions),
            )
        )
    print("WORLD", os.path.getsize(OUT) // 1024, "kB")


if __name__ == "__main__":
    main()
