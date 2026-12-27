# Builds Kroko: body, clothes, gear, rig and animations.
# Usage: Blender -b --factory-startup -P 3d/build_kroko.py -- [--out file.glb] [--cost]
# Blender axes: Z up, Kroko looks towards -Y (+Z in glTF). ".L" is Kroko's own left side (+X).
import os, sys, math

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import numpy as np
from lib import *
import kroko_anim, kroko_gestures, kroko_lod

ARG = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
opt = lambda n, d: ARG[ARG.index(n) + 1] if n in ARG else d
OUT = os.path.abspath(opt("--out", os.path.join(HERE, "models", "kroko.glb")))
reset()
TAU = 2 * math.pi
A3 = lambda *x: np.array(x, float)

# Proportions and colours
K = dict(
    green="#6fae3f",
    dark="#2f7446",
    spike="#1c5641",
    belly="#e6e8ae",
    iris="#59d8c8",
    shx=0.215,
    shz=1.345,
    neck=0.090,
    chest=0.92,
    waist=0.86,
    arm=0.84,
    thigh=0.066,
    cran=(0.120, 0.158, 0.136),
    cheek=0.054,
    sw=0.78,
    sl=1.16,
    sdeep=0.84,
    nose=0.022,
    mound=1.06,
    eye=0.049,
    eyex=0.076,  # snout width, length, depth, upturn; eyes
    lid=14,
    lidtilt=8,
    low=-24,
    smirk=0.092,
    brow=0.95,
    browtilt=9,
    teeth=0.8,
)
GREEN, DARK, SPIKE, BELLY = (lin(K[k]) for k in ("green", "dark", "spike", "belly"))
WHITE, TEAL, PINK, INK = lin("#f4f1ea"), lin("#12b8bf"), lin("#ff4f9a"), lin("#151327")
NAVY, ORANGE, CREAM = lin("#17246b"), lin("#ff8a3d"), lin("#fff0d2")
TOOTH, MOUTH, TONGUE, GOLD = lin("#fbf6e3"), lin("#5c1230"), lin("#d9566b"), lin("#ffc02a")
MATS = dict(
    skin=dict(rough=0.52),
    cloth=dict(rough=0.82, double=True),
    gloss=dict(rough=0.22),
    gold=dict(rough=0.25, metal=0.55),
    lens=dict(rough=0.08, metal=0.25),
)

# Skeleton (rest pose: arms 45 degrees out)
BO = []


def bone(n, h, p=None):
    BO.append((n, A3(*h), [b[0] for b in BO].index(p) if p else -1))


SH = A3(K["shx"], 0.02, K["shz"])
U = A3(0.72, -0.02, -0.694)
U /= np.linalg.norm(U)
EL, HA = SH + U * 0.272, SH + U * 0.272 + U * 0.245
Vh = A3(0, -1, 0) - U * (U @ A3(0, -1, 0))
Vh /= np.linalg.norm(Vh)
Nh = np.cross(U, Vh)
hp = lambda u, v, n: HA + U * u + Vh * v + Nh * n
HIP, KN, AN = A3(0.092, 0, 0.84), A3(0.105, -0.012, 0.47), A3(0.110, 0.02, 0.12)
HEAD, JAW, EYE = A3(0, 0.035, 1.60), A3(0, -0.02, 1.665), A3(K["eyex"], -0.134, 1.836)
RE = K["eye"]
TAIL = [
    A3(0, 0.06, 0.87),
    A3(0, 0.22, 0.76),
    A3(0, 0.39, 0.615),
    A3(0, 0.56, 0.52),
    A3(0, 0.73, 0.49),
    A3(0, 0.90, 0.53),
]
bone("root", (0, 0, 0))
bone("board", (0, 0, 0), "root")
bone("hips", (0, 0, 0.88), "root")
bone("spine", (0, 0.01, 1.0), "hips")
bone("chest", (0, 0.015, 1.17), "spine")
bone("neck", (0, 0.03, 1.42), "chest")
bone("head", HEAD, "neck")
bone("jaw", JAW, "head")
for i in range(5):
    bone("tail.%d" % (i + 1), TAIL[i], "tail.%d" % i if i else "hips")
FING = dict(idx=(0.030, 0.092), mid=(-0.001, 0.096), pin=(-0.031, 0.088))
for s, k in ((1, ".L"), (-1, ".R")):
    m = lambda p: (p[0] * s, p[1], p[2])
    bone("clav" + k, m((0.05, 0.02, SH[2] + 0.01)), "chest")
    bone("arm" + k, m(SH), "clav" + k)
    bone("fore" + k, m(EL), "arm" + k)
    bone("hand" + k, m(HA), "fore" + k)
    for f, (v, u) in FING.items():
        bone(f + "1" + k, m(hp(u, v, 0)), "hand" + k)
        bone(f + "2" + k, m(hp(u + 0.046, v * 1.12, 0)), f + "1" + k)
    bone("thb1" + k, m(hp(0.028, 0.036, 0.006)), "hand" + k)
    bone("thb2" + k, m(hp(0.062, 0.068, 0.012)), "thb1" + k)
    bone("leg" + k, m(HIP), "hips")
    bone("shin" + k, m(KN), "leg" + k)
    bone("foot" + k, m(AN), "shin" + k)
    bone("eye" + k, m(EYE), "head")
    bone("lid" + k, m(EYE), "head")
    bone("brow" + k, m((EYE[0], -0.15, 1.90)), "head")
    bone("coat" + k, m((0.13, -0.09, 1.0)), "spine")
kroko_gestures.bones(bone)
BN = [b[0] for b in BO]
BI = {n: i for i, n in enumerate(BN)}

# Mesh helpers
PARTS = {}
COST = {}


def rigid(b):
    return lambda V, F: {b: np.ones(len(V))}


def emit(name, mat, V, F, W, col, N=None, fn=None, flat=False, smooth=0, pick=None):
    """col: colour, function(points) -> colours, or (class function(centroids), [colours])."""
    V, F = np.asarray(V, float), tris(F)
    if pick is not None:
        F = F[pick(V[F].mean(1))]
    if not len(F):
        return
    if flat:
        V = V[F].reshape(-1, 3)
        F = np.arange(len(V)).reshape(-1, 3)
    if N is None:
        N = gradient(fn, V) if fn else vnormals(V, F)
    w = np.zeros((len(V), len(BN)))
    for b, x in W(V, F).items():
        w[:, BI[b]] += np.maximum(x, 0)
    if smooth:
        w = smoothw(F, w, smooth)
    o = np.argsort(-w, 1)[:, :4]
    ww = np.take_along_axis(w, o, 1)
    ww[ww < 0.012] = 0
    ww /= ww.sum(1)[:, None]
    o[ww == 0] = 0
    if isinstance(col, tuple):
        cls, cols = col[0](V[F].mean(1)).astype(int), col[1]
    else:
        cls, cols = np.zeros(len(F), int), [col]
    ln = sys._getframe(1).f_lineno
    ln = sys._getframe(2).f_lineno if sys._getframe(1).f_code.co_name == "sheet" else ln
    COST[name, ln] = COST.get((name, ln), 0) + len(F)
    for i, c in enumerate(cols):
        f = F[cls == i]
        if not len(f):
            continue
        u, inv = np.unique(f, return_inverse=True)
        cc = c(V[u]) if callable(c) else np.tile(c, (len(u), 1))
        PARTS.setdefault(name, {}).setdefault(mat, []).append((V[u], N[u], cc, o[u], ww[u], inv.reshape(-1, 3)))


def both(fn):  # build the left side, mirror for the right
    fn(1)
    fn(-1)


def mir(V, F, s):
    V = np.asarray(V, float)
    F = tris(F)
    return (V, F) if s > 0 else (V * A3(-1, 1, 1), F[:, ::-1])


def sheet(name, V, F, W, col, fn, th=0.010, smooth=0, mat="cloth", N=None):
    """Open cloth surface with a visible edge."""
    N = gradient(fn, V) if N is None else N
    emit(name, mat, V, F, W, col, N=N, smooth=smooth)
    RV, RF, RN = rim(V, F, N, th)
    c = col
    if isinstance(col, tuple):
        cls, cols = col
        c = lambda p: np.stack([cols[k] for k in cls(p).astype(int)])
    emit(name, mat, RV, RF, W, c, N=RN, smooth=smooth)


def grid(P, cu=False, cw=False):
    n, m = P.shape[:2]
    F = []
    for i in range(n if cu else n - 1):
        for j in range(m if cw else m - 1):
            F.append((i * m + j, i * m + (j + 1) % m, ((i + 1) % n) * m + (j + 1) % m, ((i + 1) % n) * m + j))
    return P.reshape(-1, 3), np.array(F)


def fnorm(V, F):
    return np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])


def outward(V, F, c):
    """Flip all triangles together so they face away from c (a point or one point per triangle)."""
    F = tris(F)
    return F if (fnorm(V, F) * (V[F].mean(1) - c)).sum() > 0 else F[:, ::-1]


def band(path, o, up, w, t, closed=True):
    """Rectangular strap along path; o = outward, up = width direction per point. Four sides with hard edges."""
    path, o, up = np.asarray(path, float), np.asarray(o, float), np.broadcast_to(np.asarray(up, float), np.shape(path))
    w = np.broadcast_to(np.asarray(w, float), len(path))[:, None]
    q = [path - up * w / 2, path - up * w / 2 + o * t, path + up * w / 2 + o * t, path + up * w / 2]
    mid = path + o * t / 2
    Vs, Fs, k = [], [], 0
    for a, b in ((1, 2), (2, 3), (3, 0), (0, 1)):
        v, f = grid(np.stack([q[a], q[b]], 1), closed)
        f = tris(f)
        c = mid.repeat(2, 0)[f].mean(1)
        f = outward(v, f, c)
        Vs.append(v)
        Fs.append(f + k)
        k += len(v)
    if not closed:
        for i in (0, -1):
            v = np.array([x[i] for x in q])
            f = outward(v, np.array([(0, 1, 2, 3)]), path[len(path) // 2])
            Vs.append(v)
            Fs.append(f + k)
            k += 4
    return np.concatenate(Vs), np.concatenate(Fs)


def pipe(pts, r, seg=8, closed=False):
    P = np.asarray(pts, float)
    n = len(P)
    r = np.broadcast_to(np.asarray(r, float), n)
    T = np.roll(P, -1, 0) - np.roll(P, 1, 0) if closed else np.gradient(P, axis=0)
    T = T / np.linalg.norm(T, axis=1)[:, None]
    up = np.cross(T[0], A3(0.3, 0.5, 0.81))
    G = []
    for i in range(n):
        up = up - T[i] * (up @ T[i])
        up /= np.linalg.norm(up)
        w = np.cross(T[i], up)
        f = np.arange(seg) * TAU / seg
        G.append(P[i] + (np.cos(f)[:, None] * up + np.sin(f)[:, None] * w) * r[i])
    V, F = grid(np.array(G), closed, True)
    F = tris(F)
    c = P.repeat(seg, 0)
    if not closed:
        k = n * seg
        V = np.concatenate([V, P[:1], P[-1:]])
        c = np.concatenate([c, P[:1], P[-1:]])
        F = np.concatenate(
            [
                F,
                [(j, (j + 1) % seg, k) for j in range(seg)],
                [((n - 1) * seg + (j + 1) % seg, (n - 1) * seg + j, k + 1) for j in range(seg)],
            ]
        )
    return V, outward(V, F, c[F].mean(1))


def spline(P, n):
    P = np.asarray(P, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    x = np.linspace(0, s[-1], n)
    m = np.gradient(P, s, axis=0) if len(P) > 2 else np.tile((P[1] - P[0]) / s[1], (2, 1))
    i = np.clip(np.searchsorted(s, x, "right") - 1, 0, len(P) - 2)
    h = (s[i + 1] - s[i])[:, None]
    t = ((x - s[i])[:, None]) / h
    return (
        (1 + 2 * t) * (1 - t) ** 2 * P[i]
        + t * (1 - t) ** 2 * h * m[i]
        + t * t * (3 - 2 * t) * P[i + 1]
        + t * t * (t - 1) * h * m[i + 1]
    )


def frame3(a):
    a = A3(*a)
    a /= np.linalg.norm(a)
    x = np.cross(a, A3(0, 0.31, 0.95) if abs(a[2]) < 0.9 else A3(0, 1, 0))
    x /= np.linalg.norm(x)
    return a, x, np.cross(a, x)


def orb(c, r, seg=14, rings=9, axis=(0, 0, 1), upto=180):
    """Sphere, or a cap of it, around axis."""
    a, x, y = frame3(axis)
    t = np.linspace(0, D(upto), rings + 1)
    f = np.arange(seg) * TAU / seg
    P = np.cos(t)[:, None, None] * a + np.sin(t)[:, None, None] * (
        np.cos(f)[None, :, None] * x + np.sin(f)[None, :, None] * y
    )
    V, F = grid(P * np.asarray(r, float) + A3(*c), False, True)
    return V, outward(V, F, A3(*c))


def spin(prof, seg, c, axis):
    """Solid of revolution: prof = [(radius, height)] around axis through c."""
    a, x, y = frame3(axis)
    f = np.arange(seg) * TAU / seg
    r = np.stack([np.cos(f), np.sin(f)], 1) @ np.stack([x, y])
    P = np.array([A3(*c) + a * h + r * R for R, h in prof])
    V, F = grid(P, False, True)
    return V, outward(V, F, P.mean((0, 1)))


def shade(base, dk, z0, z1, amt=0.7):
    return lambda p: mix(np.tile(base, (len(p), 1)), dk, sstep(p[:, 2], z0, z1) * amt)


# Head
def vbox(p, ys, w, zt, zb, r, y0, y1):
    """Rounded box whose width and height vary along y (front = -y)."""
    t = -p[:, 1]
    w, zt, zb = cv(t, ys, w), cv(t, ys, zt), cv(t, ys, zb)
    q = np.stack(
        [
            np.abs(p[:, 0]) - w + r,
            np.abs(p[:, 2] - (zt + zb) / 2) - (zt - zb) / 2 + r,
            np.abs(p[:, 1] - (y0 + y1) / 2) - abs(y1 - y0) / 2 + r,
        ]
    )
    return np.linalg.norm(np.maximum(q, 0), axis=0) + np.minimum(q.max(0), 0) - r


SL, SW, SD, NO = K["sl"], K["sw"], K["sdeep"], K["nose"]
TIP = -0.10 - 0.43 * SL


def sy(y):
    return np.where(y < -0.10, -0.10 + (y + 0.10) / SL, y)


YS = [0, 0.10, 0.20, 0.32, 0.42, 0.49, 0.53]


def snout(p):
    q = p.copy()
    q[:, 1] = sy(p[:, 1])
    q[:, 2] -= NO * sstep(-q[:, 1], 0.2, 0.5)
    return vbox(
        q,
        YS,
        np.array([0.120, 0.112, 0.094, 0.080, 0.080, 0.083, 0.062]) * SW,
        1.665 + np.array([0.13, 0.115, 0.078, 0.056, 0.052, 0.058, 0.034]) * (0.5 + 0.5 * SD),
        1.655 - np.array([0.066, 0.064, 0.058, 0.050, 0.044, 0.036, 0.020]) * SD,
        0.030,
        0.04,
        -0.53,
    )


ax_ = lambda p: np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)


def cheeks(q):
    return ell(q, (0.082 * (SW * 0.5 + 0.5), -0.015, 1.685), (K["cheek"], 0.108, 0.080 * SD))


def headf(p):
    q = ax_(p)
    ny = TIP + 0.045
    d = smin(ell(q, (0, 0.02, 1.765), K["cran"]), cheeks(q), 0.05)
    d = smin(d, snout(p), 0.045)
    d = smin(d, ell(q, (EYE[0], EYE[1] + 0.050, EYE[2] + 0.006), A3(0.066, 0.088, 0.060)), 0.045)
    d = smin(
        d, ell(q, (EYE[0] * 0.92, EYE[1] + 0.013, EYE[2] - 0.056), (0.062, 0.054, 0.036)), 0.045
    )  # flows from the lower lid into the snout, no bag
    d = smin(
        d, cap(q, (0.052 * SW, -0.20, 1.752), (0.040 * SW, -0.36 * SL, 1.722 + 0.4 * NO), 0.020, 0.012), 0.035
    )  # snout ridges
    d = smin(d, ell(q, (0.040 * SW, ny, 1.716 + NO), (0.026, 0.034, 0.020)), 0.022)
    d = smin(d, cap(q, (0, 0.032, 1.36), (0, 0.02, 1.66), K["neck"] * 1.20, K["neck"] * 0.98), 0.05)
    return d


def lip(p):
    b = sstep(-sy(p[:, 1]), 0.34, 0.06)  # rises towards the back: a grin, stronger on Kroko's left
    side = 0.5 + 0.5 * np.clip(p[:, 0] / 0.07, -1, 1)
    t = -sy(p[:, 1])
    return (
        1.650
        + NO * 0.8 * sstep(t, 0.25, 0.5)
        + b * b * (0.012 + K["smirk"] * side)
        + 0.0045 * np.sin(t * 38 + 0.6) * sstep(t, 0.08, 0.2)
    )


below = lambda p: p[:, 2] - lip(p)
JY = -0.055
jaws = lambda p: smin(snout(p), cheeks(ax_(p)), 0.045)


def corner(p):
    return sstep(p[:, 1], -0.20, -0.11) * sstep(
        below(p), -0.075, -0.035
    )  # 1 around the corner of the mouth, where jaw and head share one surface


def reach(p):
    return jaws(p) - 0.010 - 0.06 * corner(p)


def carve(p):
    return np.maximum(np.maximum(below(p) - 0.0016, p[:, 1] - JY), reach(p))  # < 0 where the lower jaw sits


def upper(p):
    return smax(headf(p), -carve(p), 0.005)


def jawskin(p):
    c = corner(p)
    return (jaws(p) + 0.0045 + 0.0015 * sstep(p[:, 1], -0.10, -0.03)) * (1 - c) + (headf(p) + 0.0004) * c


def lower(p):
    return smax(smax(jawskin(p), below(p) + 0.002, 0.005), p[:, 1] + 0.005, 0.01)


throat = lambda p: np.maximum(np.abs(p[:, 0]) - 0.064, np.maximum(p[:, 1], p[:, 2] - 1.60))


def headW(V, F):
    n = sstep(V[:, 2] - 0.25 * (V[:, 1] - 0.03), 1.52, 1.66)
    c = 1 - sstep(V[:, 2], 1.38, 1.47)
    return {"head": n, "neck": (1 - n) * (1 - c), "chest": (1 - n) * c}


skg = lambda p: mix(shade(GREEN, DARK, 1.70, 1.92, 0.62)(p), DARK, sstep(p[:, 1], 0.02, 0.18) * 0.55)
# The skin is cut exactly along the lip line; the mouth cavity is a separate coarse surface set back behind it.
V, F = fine(upper, (-0.21, -0.68, 1.50), (0.21, 0.06, 1.80), 0.012, 0.22)
emit(
    "kroko",
    "skin",
    V,
    F,
    headW,
    (lambda c: below(c) < -0.040, [MOUTH, BELLY]),
    fn=upper,
    pick=lambda c: (headf(c) < np.where(c[:, 1] < JY + 0.012, -0.0015, -0.0060)) & (carve(c) < 0.012),
)
V, F = fine(headf, (-0.21, -0.68, 1.34), (0.21, 0.23, 1.98), 0.0092, 0.185)
for q in (lambda p: np.maximum(below(p) - 0.0016, reach(p)), lambda p: p[:, 1] - JY):
    V, F = cut(V, F, q, 0.10)
V, F = keep(V, F, carve)
V, F = cut(V, F, throat)
socket = lambda p: np.linalg.norm(ax_(p) - EYE, axis=1) - RE - 0.003
V, F = keep(*cut(V, F, socket), socket)
emit("kroko", "skin", V, F, headW, (lambda c: throat(c) < 0, [skg, BELLY]), fn=headf)
V, F = fine(lower, (-0.21, -0.68, 1.52), (0.21, 0.02, 1.78), 0.012, 0.22)
emit("kroko", "skin", V, F, rigid("jaw"), MOUTH, fn=lower, pick=lambda c: (jawskin(c) < -0.0015) & (below(c) > -0.03))
V, F = fine(jawskin, (-0.21, -0.68, 1.52), (0.21, 0.02, 1.82), 0.0088, 0.16)
jl = lambda p: p[:, 2] - lip(p) + 0.030
rimline = lambda p: -below(p) - 0.0016
V, F = keep(*cut(V, F, rimline, 0.10), rimline)
V, F = keep(V, F, lambda p: -0.012 - p[:, 1])
free = lambda p: np.maximum(headf(p) - 0.0006, JY + 0.004 - p[:, 1])  # end the jaw where it meets the neck
V, F = keep(*cut(V, F, free, 0.06), free)
V, F = cut(V, F, jl)
emit("kroko", "skin", V, F, rigid("jaw"), (lambda c: jl(c) < 0, [skg, BELLY]), fn=jawskin)
tf = lambda p: smax(
    cap(p, (0, -0.10, 1.640), (0, TIP + 0.10, 1.634 + 0.5 * NO), 0.060 * SW, 0.046 * SW, 0.35), snout(p) + 0.014, 0.01
)
V, F = fine(tf, (-0.1, -0.62, 1.58), (0.1, 0, 1.70), 0.011, 0.5)
emit("kroko", "skin", V, F, rigid("jaw"), TONGUE, fn=tf)
for s in (1, -1):  # nostrils
    c = A3(s * 0.043 * SW, TIP + 0.030, 1.727 + NO)
    u = A3(s * 0.35, 0.75, 0.30)
    u /= np.linalg.norm(u)
    n = gradient(headf, c[None])[0]
    c = onto(headf, c[None], 0.0004, 8)[0]
    n = gradient(headf, c[None])[0]
    u = u - n * (u @ n)
    u /= np.linalg.norm(u)
    w = np.cross(n, u)
    t = np.arange(10) * TAU / 10
    P = c + np.outer(np.cos(t) * 0.015, u) + np.outer(np.sin(t) * 0.0065, w)
    V = np.concatenate([onto(headf, P, 0.0012, 5), onto(headf, c[None], 0.0015, 5)])
    emit(
        "kroko", "gloss", V, outward(V, np.array([(i, (i + 1) % 10, 10) for i in range(10)]), c - n), rigid("head"), INK
    )


# teeth
def edge(o, d, inset):
    t = np.linspace(0, 0.2, 500)
    P = A3(*o) + A3(*d) * t[:, None]
    P[:, 2] = lip(P)
    return P[np.argmax(snout(P) > -inset)]


def tooth(p, dz, r, h, b, lean=0):
    prof = [(1, -0.25), (0.90, 0.3), (0.52, 0.78), (0.02, 1)]
    f = np.arange(6) * TAU / 6
    P = np.array(
        [
            np.stack([p[0] + np.cos(f) * r * a + lean * q, p[1] + np.sin(f) * r * a, np.full(6, p[2] + dz * q * h)], 1)
            for a, q in prof
        ]
    )
    V, F = grid(P, False, True)
    emit("kroko", "gloss", V, outward(V, F, P.mean((0, 1))), rigid(b), TOOTH)


T, up_, dn_ = K["teeth"], A3(0, 0, 0.003), A3(0, 0, -0.004)
for s in (1, -1):
    for y, h in ((-0.17, 0.020), (-0.235, 0.027), (-0.30, 0.024), (-0.365, 0.034), (-0.42, 0.024)):
        tooth(
            edge((0, -0.10 + (y + 0.10) * SL, 0), (s, 0, 0), 0.004) + up_,
            -1,
            0.0085 + h * 0.13,
            h * T,
            "head",
            s * 0.002,
        )
    for y, h in ((-0.20, 0.018), (-0.33, 0.020), (-0.395, 0.024)):
        tooth(edge((0, -0.10 + (y + 0.10) * SL, 0), (s, 0, 0), 0.021) + dn_, 1, 0.009, h * T, "jaw")
    for a, h in ((14, 0.024), (48, 0.032)):
        tooth(
            edge((0, TIP + 0.062, 0), (s * math.sin(D(a)), -math.cos(D(a)), 0), 0.005) + up_, -1, 0.0115, h * T, "head"
        )


# eyes: colour borders are cut lines on the sphere
def eyes(s):
    c = EYE * A3(s, 1, 1)
    ax = A3(s * 0.05, -1, -0.02)
    ax /= np.linalg.norm(ax)
    k = ".L" if s > 0 else ".R"
    V, F = orb(c, RE, 22, 9, ax, 95)
    X = np.cross(ax, A3(0, 0, 1))
    X /= np.linalg.norm(X)
    Y = np.cross(X, ax)
    lo = lambda p: ((p - c) @ X / RE, (p - c) @ Y / RE)
    f1 = lambda p: np.hypot(*lo(p)) - 0.60
    f2 = lambda p: (np.hypot(lo(p)[0] / 0.13, lo(p)[1] / 0.47) - 1) * 0.13
    f3 = lambda p: np.hypot(lo(p)[0] + 0.20, lo(p)[1] - 0.12) - 0.085
    f4 = lambda p: np.hypot(*lo(p)) - 0.53
    for f in (f1, f4, f2, f3):
        V, F = cut(V, F, f, 0.08)
    I1, I2 = lin(K["iris"]), lin(K["iris"]) * A3(0.55, 0.33, 0.25)
    emit(
        "kroko",
        "gloss",
        V,
        F,
        rigid("eye" + k),
        (
            lambda p: np.where(f3(p) < 0, 3, np.where(f2(p) < 0, 2, np.where(f4(p) < 0, 1, np.where(f1(p) < 0, 4, 0)))),
            [
                lin("#f3efda"),
                lambda p: mix(np.tile(I1, (len(p), 1)), I2, sstep(lo(p)[1], -0.2, 0.5)),
                INK,
                np.ones(3),
                I2 * 0.5,
            ],
        ),
        N=(V - c) / RE,
    )
    # lids: half shells whose edge crosses the eye, lower on the inner side
    for low, el, r, tilt in ((0, K["lid"], RE + 0.0065, K["lidtilt"]), (1, K["low"], RE + 0.0030, -4)):
        a = D(tilt) * s
        R = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
        m = R @ A3(0, math.sin(D(el)), math.cos(D(el))) * (-1 if low else 1)
        V, F = orb(c, r, 24, 7, m, 90)
        N = (V - c) / r
        b = "head" if low else "lid" + k
        emit("kroko", "skin", V, F, rigid(b), mix(GREEN, DARK, 0.12 if low else 0.72), N=N)
        RV, RF, RN = rim(V, F, N, 0.010)
        emit("kroko", "skin", RV, RF, rigid(b), DARK * 0.7, N=RN)


both(eyes)


# brows: angular plates sunk into the eye mounds
def brow(s):
    k = K["brow"]
    a = D(K["browtilt"])
    P = []
    for t, h, dp in ((-1, 0.45, 0.6), (-0.45, 1.0, 1), (0.35, 0.85, 1), (1, 0.25, 0.45)):  # inner -> outer
        x = EYE[0] + t * 0.066
        z = (
            EYE[2] + 0.054 + (0.011 + 0.004 * t if s < 0 else 0) + math.sin(a) * t * 0.052 - 0.012 * t * t
        )  # Kroko's right brow sits higher
        y = EYE[1] - 0.030 + 0.030 * t * t
        w, u = 0.021 * dp * (0.7 + 0.3 * k), 0.017 * h * k
        P.append(
            [
                (x, y + w, z + u * 0.4),
                (x, y - w * 0.5, z + u),
                (x, y - w * 1.45, z - u * 0.15),
                (x, y - w * 0.5, z - u * 1.5),
            ]
        )
    P = np.array(P)
    c = P.mean(1)
    V, F = grid(P, False, True)
    V = np.concatenate([V, c[[0, -1]]])
    F = np.concatenate(
        [tris(F), [(j, (j + 1) % 4, 16) for j in range(4)], [(12 + (j + 1) % 4, 12 + j, 17) for j in range(4)]]
    )
    m = V[F].mean(1)
    axp = np.stack([np.interp(m[:, 0], c[:, 0], c[:, i]) for i in range(3)], 1)
    axp[:, 0] = np.clip(m[:, 0], c[0, 0] + 0.003, c[-1, 0] - 0.003)
    bad = (fnorm(V, F) * (m - axp)).sum(1) < 0
    F[bad] = F[bad][:, ::-1]
    V, F = mir(V, F, s)
    emit("kroko", "skin", V, F, rigid("brow.L" if s > 0 else "brow.R"), SPIKE, flat=True)


both(brow)


# back plates
def scute(p, up, fw, L, w, h, W, col=SPIKE):
    p, up, fw = A3(*p), A3(*up), A3(*fw)
    up /= np.linalg.norm(up)
    fw = fw - up * (fw @ up)
    fw /= np.linalg.norm(fw)
    sd = np.cross(up, fw)
    V = np.array(
        [
            p + fw * L * 0.5 - up * 0.012,
            p + sd * w * 0.5 - up * 0.012,
            p - fw * L * 0.5 - up * 0.012,
            p - sd * w * 0.5 - up * 0.012,
            p - fw * L * 0.28 + up * h,
        ]
    )
    emit("kroko", "skin", V, outward(V, np.array([(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]), p), W, col, flat=True)


# centre crest: flat on top so that cap, crown and headphones fit, long swept-back spikes at the nape
for a, h, L in (
    (-16, 0.020, 0.050),
    (27, 0.022, 0.056),
    (45, 0.024, 0.060),
    (62, 0.030, 0.062),
    (79, 0.050, 0.064),
    (96, 0.060, 0.064),
    (112, 0.054, 0.060),
    (127, 0.042, 0.054),
):
    a = D(a)
    d_ = A3(0, math.sin(a), math.cos(a))
    ray = A3(0, 0.01, 1.74) + d_ * np.linspace(0, 0.4, 900)[:, None]
    p = ray[len(ray) - 1 - np.argmax((headf(ray) < 0)[::-1])]
    scute(
        p,
        d_ + (A3(0, 0.7, 0.1) if h < 0.04 else A3(0, 0.5, -0.55)),
        A3(0, -1, 0.1) if h < 0.04 else A3(0, 0.1, 1),
        L,
        0.036,
        h,
        headW,
    )
for z, x, h in ((1.70, 0.044, 0.026), (1.635, 0.042, 0.028), (1.57, 0.038, 0.026)):
    for s in (1, -1):
        P = np.stack([np.full(900, x * s), np.linspace(0.4, -0.05, 900), np.full(900, z)], 1)
        p = P[np.argmax(headf(P) < 0)]
        scute(p, gradient(headf, p[None])[0], (0, 0.25, 1), 0.062, 0.046, h, headW)

# Tail
TR = [0.088, 0.078, 0.062, 0.046, 0.030, 0.006]


def tailf(p):
    d = None
    for i in range(5):
        q = cap(p, TAIL[i], TAIL[i + 1], TR[i], TR[i + 1])
        d = q if d is None else smin(d, q, 0.035)
    return d


def tailW(V, F):
    s = np.stack([np.linalg.norm(V - (TAIL[i] + TAIL[i + 1]) / 2, axis=1) for i in range(5)])
    w = np.exp(-(s - s.min(0)) / 0.035)
    w /= w.sum(0)
    return {"tail.%d" % (i + 1): w[i] for i in range(5)}


V, F = fine(tailf, (-0.12, -0.05, 0.42), (0.12, 0.95, 0.99), 0.0125, 0.21)
ty, tz = [q[1] for q in TAIL], [q[2] for q in TAIL]
tu = lambda p: p[:, 2] - np.interp(p[:, 1], ty, tz) + np.interp(p[:, 1], ty, np.array(TR) * 0.52)
V, F = cut(V, F, tu)
emit(
    "kroko",
    "skin",
    V,
    F,
    tailW,
    (
        lambda c: tu(c) < 0,
        [lambda p: mix(np.tile(mix(GREEN, DARK, 0.35), (len(p), 1)), DARK, sstep(tu(p), 0.04, 0.15)), BELLY],
    ),
    fn=tailf,
)
for t, x, h in (
    (0.9, 0.026, 0.040),
    (1.35, 0.026, 0.044),
    (1.8, 0.024, 0.044),
    (2.25, 0.020, 0.042),
    (2.7, 0.014, 0.040),
    (3.15, 0, 0.044),
    (3.55, 0, 0.038),
    (3.95, 0, 0.032),
    (4.35, 0, 0.024),
):
    i = int(t)
    c = TAIL[i] + (TAIL[i + 1] - TAIL[i]) * (t - i)
    fw = TAIL[i] - TAIL[i + 1]
    for s in ((1, -1) if x else (1,)):
        up = A3(0, 0.6, 1) if i < 3 else A3(0, 0, 1)
        up = up - fw * (up @ fw) / (fw @ fw)
        up /= np.linalg.norm(up)
        ray = c + A3(x * s, 0, 0) + up * np.linspace(0, 0.12, 300)[:, None]
        p = ray[np.argmax(tailf(ray) > 0)]
        scute(p, up + A3(s * 0.35 * (x > 0), 0, 0), fw, 0.068, 0.034, h, tailW)

# Arms and hands
AR = K["arm"]
HS = 0.92 + 0.10 * AR


def hloc(p):
    q = p - HA
    return np.stack([q @ U, q @ Vh, q @ Nh], 1)


FS = {
    "idx1": ((0.080, 0.029, 0), (0.138, 0.034, 0), 0.0195, 0.0180),
    "idx2": ((0.138, 0.034, 0), (0.180, 0.036, 0.004), 0.0180, 0.0145),
    "mid1": ((0.084, -0.001, 0), (0.144, -0.001, 0), 0.0200, 0.0185),
    "mid2": ((0.144, -0.001, 0), (0.188, -0.001, 0.004), 0.0185, 0.0150),
    "pin1": ((0.076, -0.030, 0), (0.132, -0.035, 0), 0.0185, 0.0170),
    "pin2": ((0.132, -0.035, 0), (0.168, -0.038, 0.004), 0.0170, 0.0140),
    "thb1": ((0.022, 0.030, 0.006), (0.062, 0.066, 0.012), 0.0215, 0.0195),
    "thb2": ((0.062, 0.066, 0.012), (0.098, 0.086, 0.014), 0.0195, 0.0155),
}
FN = ("idx", "mid", "pin", "thb")


def handf(p):
    q = hloc(p) / HS
    d = smin(
        ell(q, (0.050, 0.000, 0), (0.054, 0.047, 0.026)),
        cap(q, (-0.05, 0, 0), (0.03, 0, 0), 0.030 * AR**0.5, 0.032),
        0.03,
    )
    for a in FN:
        d = smin(d, np.minimum(cap(q, *FS[a + "1"]), cap(q, *FS[a + "2"])), 0.02 if a == "thb" else 0.012)
    return d * HS


LF = np.stack([U, Vh, Nh], 1)


def armf(p):
    d = cap(p, SH, EL, 0.056 * AR, 0.044 * AR)
    d = smin(d, ell(p @ LF, SH @ LF + A3(0.13, 0.012, 0), (0.085, 0.046 * AR**1.4, 0.046 * AR**1.4)), 0.03)
    d = smin(d, cap(p, EL, HA, 0.043 * AR, 0.029 * AR**0.5), 0.03)
    d = smin(d, ell(p @ LF, EL @ LF + A3(0.075, 0, 0), (0.085, 0.049 * AR, 0.043 * AR)), 0.03)
    return smin(d, handf(p), 0.025)


def aw(V):
    """Weight of the arm chain against the torso."""
    q = ax_(V)
    s = (q - SH) @ U
    da = np.linalg.norm(q - SH - np.clip(s, 0, 0.6)[:, None] * U, axis=1) - 0.06
    return sstep(s, -0.05, 0.11) * sstep(loft(q, 0) - da, -0.05, 0.05)


def chain(V, a, e=(-0.055, 0.055)):
    q = ax_(V)
    f = sstep((q - EL) @ U, *e)
    h = sstep((q - HA) @ U, -0.035, 0.03)
    r = {}
    for k, m in ((".L", V[:, 0] > 0), (".R", V[:, 0] <= 0)):
        r.update({"arm" + k: a * (1 - f) * m, "fore" + k: a * f * (1 - h) * m, "hand" + k: a * f * h * m})
    return r


def handW(V, F):
    q = hloc(ax_(V)) / HS
    w = chain(V, np.ones(len(V)))
    k = ".L" if V[:, 0].mean() > 0 else ".R"
    d = {n: np.minimum(cap(q, *FS[n + "1"]), cap(q, *FS[n + "2"])) for n in FN}
    for f in FN:
        a1, b1 = A3(*FS[f + "1"][0]), A3(*FS[f + "1"][1])
        L = np.linalg.norm(b1 - a1)
        t = (q - a1) @ (b1 - a1) / L
        g = sstep(np.min([d[n] for n in FN if n != f], 0) - d[f], -0.004, 0.008) * sstep(t, -0.004, 0.028)
        x2 = sstep(t, L - 0.014, L + 0.014)
        for n in w:
            w[n] = w[n] * (1 - g)
        w[f + "1" + k] = g * (1 - x2)
        w[f + "2" + k] = g * x2
    return w


# Torso and tops
CH, WA = K["chest"], K["waist"]
LZ = [0.76, 0.86, 0.98, 1.10, 1.24, 1.34, 1.42, 1.50]
LA = np.array([0.158, 0.160, 0.142, 0.160, 0.196, 0.200, 0.120, 0.08]) * np.array(
    [1, 1, WA, (WA + CH) / 2, CH, CH, 1, 1]
)
LB = np.array([0.122, 0.120, 0.104, 0.114, 0.130, 0.118, 0.088, 0.07]) * np.array(
    [1, 1, WA, (WA + CH) / 2, CH**0.7, CH**0.7, 1, 1]
)


def loft(p, g, za=None, zb=None):
    z = p[:, 2]
    a = cv(z, LZ, LA + g if za is None else za)
    b = cv(z, LZ, LB + g if zb is None else zb)
    r = ((np.abs(p[:, 0]) / a) ** 2.35 + (np.abs(p[:, 1] - 0.01) / b) ** 2.35) ** (1 / 2.35)
    return (r - 1) * np.minimum(a, b)


TRAP = (A3(0, 0.035, 1.425), A3(0.165, 0.030, 1.372))  # line of the trapezius from neck to shoulder


def torsof(p, g=0.0):
    q = ax_(p)
    d = smin(loft(q, g), cap(q, (0, 0.015, SH[2] - 0.005), SH + A3(-0.03, 0, -0.004), 0.062 + g, 0.056 * AR + g), 0.05)
    d = smin(d, cap(q, *TRAP, 0.050 + g, 0.034 + g), 0.04)
    return smax(d, q[:, 2] - 1.45 - g, 0.03)


def spineW(V, F=None):
    z = V[:, 2]
    a, b = sstep(z, 0.90, 1.05), sstep(z, 1.07, 1.24)
    return {"hips": 1 - a, "spine": a * (1 - b), "chest": a * b}


def topW(flaps=0.0):
    def f(V, F):
        a = aw(V)
        x = np.abs(V[:, 0])
        w = {k: v * (1 - a) for k, v in spineW(V).items()}
        cl = sstep(x, 0.05, 0.20) * sstep(V[:, 2], 1.20, 1.34) * 0.8
        fl = 0
        for k, m in ((".L", V[:, 0] > 0), (".R", V[:, 0] <= 0)):
            w["clav" + k] = w["chest"] * cl * m
            if flaps:
                w["coat" + k] = flaps * sstep(V[:, 2], 1.04, 0.84) * sstep(V[:, 1], 0.10, -0.02) * m * (1 - a)
                fl = fl + w["coat" + k]
        w["chest"] = w["chest"] * (1 - cl)
        for k in ("hips", "spine"):
            w[k] = w[k] * (1 - np.clip(fl, 0, 1))
        w.update(chain(V, a, (-0.07, 0.03)))
        return w

    return f


# fit of each top: g = ease, end = where the sleeve stops, sl = sleeve radius along the arm, gap = half width of the
# open front
SHIRT = dict(
    g=0.030,
    hem=0.800,
    end=(SH, 0.165),
    sl=([0, 0.27, 0.52], [0.078, 0.088, 0.088]),
    pad=0.070,
    guard=0.262,
    flare=0.034,
    gap=([0.78, 0.90, 1.05, 1.25, 1.40], [0.135, 0.118, 0.098, 0.078, 0.080]),
)
BLAZER = dict(
    g=0.049,
    hem=0.775,
    end=(EL, 0.062),
    sl=([0, 0.15, 0.21, 0.30, 0.52], [0.100, 0.108, 0.096, 0.080, 0.076]),
    pad=0.092,
    guard=0.30,
    flare=0.040,
    gap=([0.78, 0.90, 1.05, 1.25, 1.40], [0.165, 0.142, 0.120, 0.104, 0.108]),
)


def topf(p, J):
    q = ax_(p)
    z = q[:, 2]
    fl = J["flare"] * np.array([1, 0.6, 0.15, 0, 0, 0, 0, 0])
    d = loft(q, 0, LA + J["g"] + fl, LB + J["g"] + fl)
    d = smin(d, cap(q, (0, 0.015, SH[2] - 0.012), SH + A3(-0.018, 0, 0), J["pad"], J["pad"] + 0.004), 0.05)
    d = smin(d, cap(q, *TRAP, 0.050 + J["g"], 0.034 + J["g"]), 0.04)
    al = (q - SH) @ U
    ar = np.linalg.norm(q - SH - np.clip(al, 0, 0.6)[:, None] * U, axis=1)
    rr = cv(al, *J["sl"])
    if J is BLAZER:  # gathered folds of the pushed-up sleeve
        s = al - 0.272
        ph = np.arctan2((q - SH) @ Vh, (q - SH) @ Nh)
        rr = rr + 0.006 * np.sin(s * 150 + 0.9 * np.sin(ph)) * sstep(s, -0.06, 0.0) + 0.010 * sstep(s, -0.04, 0.05)
    d = smin(d, smax(ar - rr, -al - 0.02, 0.02), 0.095 if J is BLAZER else 0.045)  # the blazer is roomier under the arm
    return smax(d, z - 1.445 - J["g"] + 0.030, 0.03)


shirtf, blazerf = lambda p: topf(p, SHIRT), lambda p: topf(p, BLAZER)


def front(x, z, f, lev=0.0):
    """Points on the front of surface f at the given x, z."""
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float))
    a, b = np.full(x.shape, -0.45), np.full(x.shape, 0.02)
    for _ in range(30):
        m = (a + b) / 2
        o = f(np.stack([x.ravel(), m.ravel(), z.ravel()], 1)).reshape(x.shape) - lev > 0
        a, b = np.where(o, m, a), np.where(o, b, m)
    return np.stack([x, a, z], -1)


def topmesh(f, J, h, ratio):
    q_ = lambda p: np.abs(p[:, 0])
    V, F = fine(f, (-0.70, -0.30, 0.72), (0.70, 0.32, 1.52), h, ratio)
    for c in (
        lambda p: np.maximum(q_(p) - cv(p[:, 2], *J["gap"]), p[:, 1]),  # open front
        lambda p: np.maximum(np.hypot(p[:, 0], p[:, 1] - 0.028) - 0.119, 1.37 - p[:, 2]),  # neck
        lambda p: np.maximum(J["end"][1] - (ax_(p) - J["end"][0]) @ U, J["guard"] - q_(p)),  # sleeve end
        lambda p: np.maximum(p[:, 2] - J["hem"] - 0.02 * sstep(-p[:, 1], -0.1, 0.15), q_(p) - 0.33),  # hem
        lambda p: np.maximum(np.hypot(p[:, 0], np.maximum(p[:, 2] - 0.795, 0) * 0.85) - 0.092, 0.02 - p[:, 1]),
    ):  # vent for the tail
        V, F = keep(*cut(V, F, c), c)
    return V, F


def lapels(name, col, f, J, lev, W, wmax, zlo, out=0.0):
    gapz = lambda z: cv(z, *J["gap"])

    def one(s):
        t = np.linspace(0, 1, 15)[:, None]
        u = np.linspace(0, 1, 6)[None]
        zi, zo = zlo + (1.352 - zlo) * t, zlo + (1.292 - zlo) * t
        P = front(gapz(zi) - 0.006 + wmax * np.sin(t * 1.25) / math.sin(1.25) * u, zi + (zo - zi) * u, f, lev)
        P[..., 1] -= 0.007 * np.sin(np.pi * u) * np.minimum(1, t * 5)
        V, F = grid(P)
        V, F = mir(V, outward(V, F, A3(0.1, 0.3, 1.2)), s)
        sheet(name, V, F, W, col, None, 0.012, N=vnormals(V, F))
        # collar: from the notch around the neck to the centre back
        a0, b0 = front(gapz(1.362) - 0.004, 1.362, f, lev), front(gapz(1.362) + 0.062, 1.318, f, lev)
        a1, b1 = front(0.088, 1.395, f, lev), front(0.158, 1.352, f, lev)
        I = spline(
            [
                a0,
                a1 * 0.5 + A3(0.098, -0.055, 1.415) * 0.5,
                (0.112 + out, 0.02, 1.445),
                (0.082 + out * 0.8, 0.098 + out * 0.7, 1.468),
                (0, 0.128 + out, 1.476),
            ],
            15,
        )
        O = spline(
            [
                b0,
                b1 * 0.6 + A3(0.165, -0.055, 1.385) * 0.4,
                (0.172 + out, 0.022, 1.405),
                (0.122 + out * 0.8, 0.142 + out * 0.7, 1.400),
                (0, 0.172 + out, 1.392),
            ],
            15,
        )
        u = np.linspace(0, 1, 5)[None, :, None]
        P = I[:, None] * (1 - u) + O[:, None] * u
        P[..., 2] += 0.014 * np.sin(np.pi * u[..., 0])
        q = P.reshape(-1, 3)
        k = f(q) < lev
        q[k] = onto(f, q[k], lev, 6)
        V, F = grid(q.reshape(P.shape))
        V, F = mir(V, outward(V, F, A3(0, 0.02, 1.36)), s)
        sheet(name, V, F, W, col, None, 0.010, N=vnormals(V, F))

    both(one)


def patch(name, x, z, f, lev, W, col, th=0.008):
    """Piece of cloth sewn onto the front; x, z are 2D grids."""
    V, F = grid(front(x, z, f, lev))
    F = outward(V, F, A3(0, 0.1, 1))
    sheet(name, V, F, W, col, None, th, N=vnormals(V, F))


def quad(x0, x1, z0, z1, n=5, m=4):
    return np.meshgrid(np.linspace(x0, x1, n), np.linspace(z0, z1, m), indexing="ij")


def button(name, x, z, f, W, r=0.010, col=GOLD, mat="gold"):
    p = front(x, z, f, 0.002)
    V, F = orb(p, (r, 0.006, r), 9, 4, (0, -1, 0), 90)
    emit(name, mat, V, F, lambda V, F: {k: np.full(len(V), v[0]) for k, v in W(np.tile(p, (2, 1)), None).items()}, col)


# bare torso, only what the open shirt shows, with a pale belly in horizontal plates
f = lambda p: torsof(p, -0.004)
V, F = fine(f, (-0.25, -0.2, 0.86), (0.25, 0.2, 1.48), 0.0125, 0.18)
emit(
    "kroko",
    "skin",
    V,
    F,
    topW(),
    GREEN,
    fn=f,
    pick=lambda c: ((c[:, 1] < 0.06) | (c[:, 2] > 1.36)) & (np.abs(c[:, 0]) < 0.22),
)
zs = np.linspace(0.90, 1.428, 14)
for i in range(len(zs) - 1):
    for a, b, k in ((zs[i], zs[i] + 0.034, 1.0), (zs[i] + 0.034, zs[i + 1], 0.78)):
        z = np.array([a, b])
        w = cv(z, [0.8, 1.1, 1.3, 1.45], [0.085, 0.100, 0.098, 0.058])
        P = front(np.linspace(-1, 1, 7)[:, None] * w[None], z[None], f, 0.0034 if k == 1 else 0.0022)
        V, F = grid(P)
        emit("kroko", "skin", V, outward(V, F, A3(0, 0.1, z.mean())), topW(), BELLY * k, fn=f)


def like(PV, PW):
    """Weights copied from the nearest points of another mesh, so that prints stick to the cloth."""

    def W(V, F):
        d = ((V[:, None] - PV[None]) ** 2).sum(2)
        i = np.argsort(d, 1)[:, :3]
        k = 1 / (np.take_along_axis(d, i, 1) + 1e-7)
        k /= k.sum(1)[:, None]
        w = (PW[i] * k[..., None]).sum(1)
        return {n: w[:, j] for n, j in BI.items()}

    return W


def outline(kind):
    """Print motif as triangles in the plane, radius about 1, y up: list of (points, faces, colour number)."""
    out = []
    strip = lambda L, R, c: out.append(
        (
            np.concatenate([L, R]),
            [q for i in range(len(L) - 1) for q in ((i, i + len(L), i + 1), (i + 1, i + len(L), i + len(L) + 1))],
            c,
        )
    )
    disc = lambda P, c: out.append(
        (
            np.concatenate([P, P * 0.5, [[0, 0]]]),
            [
                q
                for i in range(len(P))
                for j in ((i + 1) % len(P),)
                for q in ((i, j, len(P) + i), (j, len(P) + j, len(P) + i), (len(P) + i, len(P) + j, 2 * len(P)))
            ],
            c,
        )
    )
    if kind == "leaf":  # palm frond: a bent rib with tapering blades
        t = np.linspace(0, 1, 9)
        rib = np.stack([1.9 * t - 0.95, 0.55 * np.sin(t * 2.2) - 0.3], 1)
        g = np.gradient(rib, axis=0)
        g /= np.linalg.norm(g, axis=1)[:, None]
        n = np.stack([-g[:, 1], g[:, 0]], 1)
        for i in range(9):
            L = 0.80 * math.sin(math.pi * (0.12 + 0.80 * t[i])) + 0.06
            for sd in ((1, -1) if i < 8 else (0,)):
                d = g[i] * (0.75 if sd else 1) + n[i] * sd
                d /= np.linalg.norm(d)
                w = np.array([-d[1], d[0]]) * 0.105
                out.append(
                    (
                        np.array([rib[i], rib[i] + d * L * 0.45 + w, rib[i] + d * L, rib[i] + d * L * 0.45 - w]),
                        [(0, 1, 2), (0, 2, 3)],
                        0,
                    )
                )
        strip(rib + n * 0.035, rib - n * 0.035, 0)
    else:  # hibiscus: five petals and a stamen
        a = (np.arange(25) + 2.5) * TAU / 25
        rr = 0.50 + 0.48 * np.abs(np.cos(2.5 * a)) ** 0.8 - 0.07 * np.abs(np.cos(2.5 * a)) ** 14
        disc(np.stack([rr * np.cos(a), rr * np.sin(a)], 1), 0)
        b = np.arange(9) * TAU / 9
        disc(np.stack([np.cos(b), np.sin(b)], 1) * 0.22, 1)
    return out


def print_cloth(V, F, W, prints):
    """Prints motifs onto the shirt and clips them at its edges. prints: (kind, x, height, back?, radius, turn, colours)."""
    PW = np.zeros((len(V), len(BN)))
    for b, x in W(V, F).items():
        PW[:, BI[b]] += np.maximum(x, 0)
    used = np.unique(F)
    PW = smoothw(F, PW, 5)[used]
    stick = like(V[used], PW)
    for layer, (kind, x, z, back, R, turn, cols) in enumerate(prints):
        c = onto(shirtf, A3(x, 0.16 if back else -0.16, z)[None], 0, 14)[0]
        n = gradient(shirtf, c[None])[0]
        a = np.cross(A3(0, 0, 1), n)
        a /= np.linalg.norm(a)
        b = np.cross(n, a)
        th = math.radians(turn)
        a, b = a * math.cos(th) + b * math.sin(th), b * math.cos(th) - a * math.sin(th)
        for P, T_, k in outline(kind):
            X = onto(shirtf, c + (P[:, :1] * a + P[:, 1:] * b) * R, 0.0022 + 0.0008 * (kind == "hib") * (1 + k), 10)
            T_ = np.array(T_)
            if (fnorm(X, T_) @ n).sum() < 0:
                T_ = T_[:, ::-1]
            for e in EDGES:
                X, T_ = keep(*cut(X, T_, e, 0.02), e)
            if len(T_):
                emit("kroko", "cloth", X, T_, stick, cols[k % len(cols)], fn=shirtf)


AQUA, PETROL = lin("#25d6cf"), lin("#0b6f86")
# ground colour, collar, trim of the shorts, prints
GROUND, COLLAR, TRIM, PRINTS = (
    lin("#ff4796"),
    lin("#0fb3b6"),
    AQUA,
    [
        ("leaf", 0.200, 1.22, False, 0.115, 60, [AQUA]),
        ("leaf", 0.175, 0.96, False, 0.125, 118, [PETROL]),
        ("leaf", -0.200, 1.13, False, 0.125, 122, [AQUA]),
        ("leaf", -0.180, 0.90, False, 0.115, 58, [PETROL]),
        ("hib", 0.190, 1.085, False, 0.062, 10, [CREAM, GOLD]),
        ("hib", -0.175, 1.005, False, 0.062, 40, [CREAM, GOLD]),
        ("hib", -0.215, 1.275, False, 0.050, 0, [CREAM, GOLD]),
        ("hib", 0.205, 0.855, False, 0.050, 20, [CREAM, GOLD]),
        ("leaf", -0.10, 1.22, True, 0.135, 40, [AQUA]),
        ("leaf", 0.105, 1.07, True, 0.115, 130, [PETROL]),
        ("leaf", -0.12, 0.95, True, 0.130, 110, [AQUA]),
        ("hib", 0.10, 1.27, True, 0.062, 0, [CREAM, GOLD]),
        ("hib", -0.03, 1.08, True, 0.062, 0, [CREAM, GOLD]),
        ("hib", 0.14, 0.91, True, 0.060, 0, [CREAM, GOLD]),
    ],
)
in_ = 0.004
EDGES = [
    lambda p: np.maximum(np.abs(p[:, 0]) - cv(p[:, 2], *SHIRT["gap"]) - in_, p[:, 1]),
    lambda p: np.maximum(SHIRT["end"][1] - in_ - (ax_(p) - SH) @ U, SHIRT["guard"] - np.abs(p[:, 0])),
    lambda p: np.maximum(p[:, 2] - SHIRT["hem"] - in_ - 0.02 * sstep(-p[:, 1], -0.1, 0.15), np.abs(p[:, 0]) - 0.33),
    lambda p: np.maximum(np.hypot(p[:, 0], np.maximum(p[:, 2] - 0.795, 0) * 0.85) - 0.092 - in_, 0.02 - p[:, 1]),
    lambda p: np.maximum(np.hypot(p[:, 0], p[:, 1] - 0.025) - 0.112 - in_, 1.37 - p[:, 2]),
]
W = topW(0.9)
V, F = topmesh(shirtf, SHIRT, 0.0125, 0.20)
sheet("kroko", V, F, W, GROUND, shirtf, 0.011, smooth=5)
print_cloth(V, F, W, PRINTS)
lapels("kroko", COLLAR, shirtf, SHIRT, 0.006, W, 0.086, 1.10, 0.016)
# gear.jacket2: pale 80s blazer with pushed-up sleeves, worn over the shirt
J2 = "gear.jacket2"
V, F = topmesh(blazerf, BLAZER, 0.0140, 0.19)
sheet(J2, V, F, W, WHITE, blazerf, 0.012, smooth=5)
lapels(J2, lin("#ddd9e6"), blazerf, BLAZER, 0.006, W, 0.080, 1.0, 0.044)


def pocket(s):
    x, z = quad(0.150, 0.222, 0.835, 0.905)
    patch(J2, x * s, z, blazerf, 0.006, W, lin("#ddd9e6"))


both(pocket)
for z in (0.955, 0.89):
    button(J2, float(cv(np.array([z]), *BLAZER["gap"])[0]) + 0.020, z, blazerf, W)
P = np.array([[(0.160, 1.180), (0.200, 1.180)], [(0.162, 1.200), (0.200, 1.200)], [(0.180, 1.224), (0.188, 1.214)]])
patch(J2, P[..., 0], P[..., 1], blazerf, 0.009, W, PINK)


# visible part of the arms
def armskin(s):
    V, F = fine(armf, (0.15, -0.16, 0.72), (0.78, 0.12, 1.45), 0.0092, 0.20)
    V, F = keep(V, F, lambda p: (p - SHIRT["end"][0]) @ U - SHIRT["end"][1] + 0.05)
    inner = lambda p: (p - SH) @ Nh - 0.012
    V, F = cut(V, F, inner)
    V, F = mir(V, F, s)
    emit(
        "kroko",
        "skin",
        V,
        F,
        handW,
        (
            lambda c: inner(ax_(c)) > 0,
            [
                lambda p: mix(np.tile(GREEN, (len(p), 1)), DARK, sstep((ax_(p) - SH) @ -Nh, 0.0, 0.05) * 0.5),
                mix(GREEN, BELLY, 0.55),
            ],
        ),
        fn=lambda p: armf(ax_(p)),
    )
    for n in FN:  # claws
        a, b, _, r = FS[n + "2"]
        a, b = A3(*a), A3(*b)
        u = (b - a) / np.linalg.norm(b - a)
        P = [hp(*((b + u * r * k - A3(0, 0, 0.003)) * HS)) for k in (0.35, 1.0, 1.75)]
        V, F = mir(*pipe(P, [r * 0.62, r * 0.5, r * 0.08], 7), s)
        emit("kroko", "gloss", V, F, rigid(n + ("2.L" if s > 0 else "2.R")), SPIKE)


both(armskin)

# Legs, trousers, shoes
TH = K["thigh"]


def legW(V, F):
    z = V[:, 2]
    l = sstep(z, 0.93, 0.78)
    L = sstep(V[:, 0], -0.018, 0.018)
    k = sstep(z, KN[2] + 0.055, KN[2] - 0.055)
    a = sstep(z, 0.17, 0.10)
    r = {"hips": 1 - l}
    for n, m in ((".L", L), (".R", 1 - L)):
        r.update({"leg" + n: l * m * (1 - k), "shin" + n: l * m * k * (1 - a), "foot" + n: l * m * k * a})
    return r


def legf(p, r0, r1, r2, calf=False):
    q = np.stack(
        [
            np.sqrt(p[:, 0] ** 2 + (0.024 * sstep(p[:, 2], 0.66, 0.80)) ** 2) if not calf else np.abs(p[:, 0]),
            p[:, 1],
            p[:, 2],
        ],
        1,
    )
    d = smin(cap(q, HIP + A3(0, 0, -0.02), KN, r0, r1), cap(q, KN, AN, r1, r2), 0.03)
    if calf:  # two calf heads that taper into the heel tendon, a knee cap and a shin edge
        d = smin(d, ell(q, (KN[0] + 0.018, 0.034, 0.365), (0.032, 0.046, 0.098)), 0.022)
        d = smin(d, ell(q, (KN[0] - 0.012, 0.032, 0.345), (0.030, 0.044, 0.092)), 0.022)
        d = smin(d, ell(q, (KN[0], -0.040, 0.478), (0.030, 0.022, 0.036)), 0.018)
        d = smin(d, cap(q, KN + A3(0.001, -0.028, -0.06), AN + A3(0, -0.014, 0.06), 0.016, 0.012), 0.02)
    return d


def rbox(x, y, hx, hy, r, ri=None):
    """Rounded rectangle; ri = corner radius on the inner (-x) side."""
    r = r if ri is None else np.where(x < 0, ri, r)
    return (
        np.hypot(np.maximum(np.abs(x) - hx + r, 0), np.maximum(np.abs(y) - hy + r, 0))
        + np.minimum(np.maximum(np.abs(x) - hx, np.abs(y) - hy) + r, 0)
        - r
    )


def pantsf(p):
    """Loose shorts: the front is one flat, smooth panel from the waistband down to both hems."""
    z = p[:, 2]
    x = np.abs(p[:, 0])
    k = [0.55, 0.70, 0.84, 0.95]
    X, fr, bk = (
        cv(z, k, [0.218, 0.207, 0.180, 0.143]),
        cv(z, k, [0.116, 0.115, 0.112, 0.097]),
        cv(z, k, [0.108, 0.118, 0.130, 0.116]),
    )
    y, hy = p[:, 1] - (bk - fr) / 2, (bk + fr) / 2
    inn = 0.010 + 0.10 * np.maximum(0.68 - z, 0)
    legs = rbox(x - (X + inn) / 2, y, (X - inn) / 2, hy, 0.098, 0.030)
    seat = smax(rbox(x, y, X, hy, 0.098), 0.672 - z, 0.008)
    return smax(np.minimum(legs, seat), z - 0.955, 0.01)


HEM = 0.575
hem = lambda p: p[:, 2] - HEM
turnup = lambda p: hem(p) - 0.029
seam = lambda p: np.interp(p[:, 2], [0.12, 0.47, 0.84], [0.02, -0.012, 0])
stripe = lambda p: np.where((np.abs(p[:, 0]) > 0.10) & (p[:, 2] < 0.9), 0.0085 - np.abs(p[:, 1] - seam(p)), -0.02)
V, F = fine(pantsf, (-0.27, -0.21, HEM - 0.05), (0.27, 0.21, 1.0), 0.0125, 0.19)
V, F = keep(*cut(V, F, hem), hem)
V, F = keep(V, F, lambda p: 0.945 - p[:, 2])
V, F = cut(V, F, turnup)
V, F = cut(V, F, lambda p: p[:, 1] - seam(p) - 0.0085, 0.04)
V, F = cut(V, F, lambda p: p[:, 1] - seam(p) + 0.0085, 0.04)
sheet(
    "kroko",
    V,
    F,
    legW,
    (lambda c: np.where(turnup(c) < 0, 1, np.where(stripe(c) > 0, 1, 0)), [lin("#f0dfc0"), TRIM]),
    pantsf,
    0.010,
    smooth=4,
)
# waistband with a drawstring
f = np.arange(44) * TAU / 44
dirs = np.stack([np.sin(f), -np.cos(f), 0 * f], 1)
P = onto(pantsf, A3(0, 0.01, 0.925) + dirs * A3(0.17, 0.13, 0), 0.001, 6)
P[:, 2] = 0.925
V, F = band(P, dirs, (0, 0, 1), 0.030, 0.008)
emit("kroko", "cloth", V, F, rigid("hips"), TRIM)
for s in (1, -1):
    p = front(0.004 * s, 0.915, pantsf, 0.012)
    V, F = pipe(spline([p, p + A3(0.016 * s, -0.008, -0.03), p + A3(0.012 * s, -0.004, -0.075)], 6), 0.0045, 6)
    emit("kroko", "cloth", V, F, rigid("hips"), WHITE)


def legskin(s):
    g = lambda p: legf(p, TH * 0.98, 0.045, 0.029, True)
    V, F = fine(g, (0, -0.13, 0.06), (0.24, 0.15, HEM + 0.10), 0.012, 0.35)
    V, F = keep(V, F, lambda p: HEM + 0.06 - p[:, 2])
    V, F = mir(V, F, s)
    emit(
        "kroko",
        "skin",
        V,
        F,
        legW,
        lambda p: mix(np.tile(GREEN, (len(p), 1)), DARK, sstep(p[:, 1], -0.02, 0.06) * 0.5),
        fn=g,
    )


both(legskin)


def foot(s):
    b = "foot.L" if s > 0 else "foot.R"
    X = AN[0]
    toes = ((-0.040, -0.185), (0.004, -0.205), (0.046, -0.185))

    def g(p):
        q = p - A3(X, 0, 0)
        d = smin(
            ell(q, (0, 0.035, 0.042), (0.040, 0.052, 0.044)),
            cap(q, (0, 0.02, 0.14), (0, 0.02, 0.07), 0.030, 0.038),
            0.03,
        )
        d = smin(d, cap(q, (0, 0.01, 0.058), (0.004, -0.115, 0.030), 0.040, 0.036), 0.04)
        for x, y in toes:
            d = smin(d, cap(q, (x * 0.55, -0.10, 0.034), (x, y, 0.022), 0.026, 0.021), 0.018)
        return smax(d, 0.003 - p[:, 2], 0.008)

    V, F = fine(g, (X - 0.10, -0.25, -0.01), (X + 0.10, 0.12, 0.16), 0.0095, 0.3)
    V, F = mir(V, F, s)
    emit(
        "kroko",
        "skin",
        V,
        F,
        rigid(b),
        lambda p: mix(np.tile(GREEN, (len(p), 1)), DARK, sstep(p[:, 1], -0.02, 0.06) * 0.5),
        fn=lambda p: g(ax_(p)),
    )
    for x, y in toes:
        u = A3(x * 0.5, -0.09, -0.01)
        u /= np.linalg.norm(u)
        c = A3(X + x, y, 0.024)
        V, F = mir(*pipe([c + u * 0.010, c + u * 0.026, c + u * 0.044], [0.013, 0.010, 0.001], 7), s)
        emit("kroko", "gloss", V, F, rigid(b), SPIKE)


both(foot)

# Jewellery and gear
base = lambda p: torsof(p, 0.008)
CW = rigid("chest")


def neckpath(n, r, z0, drop, lev):
    """Loop around the neck that rests on the chest."""
    a = np.arange(n) * TAU / n
    P = np.stack([r * np.sin(a), 0.03 + r * np.cos(a), z0 - drop * np.maximum(0, -np.cos(a)) ** 1.6], 1)
    g = lambda p: np.minimum(base(p), headf(p))
    k = g(P) < lev
    P[k] = onto(g, P[k], lev, 10)
    k = P[:, 1] < -0.03
    P[k] = front(P[k, 0], P[k, 2], g, lev)
    return P


def links(name, P, r, t):
    T_ = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    a = np.arange(7) * TAU / 7
    for i in range(len(P)):
        L = np.linalg.norm(T_[i])
        u = T_[i] / L
        k = 0.50 + 0.50 * float(sstep(-P[i][2], -1.385, -1.33))  # slimmer links under the collar
        o = P[i] - A3(0, 0.03, P[i][2])
        o = o - u * (o @ u)
        o /= np.linalg.norm(o)
        w = np.cross(u, o)
        V, F = pipe(
            P[i] + np.outer(np.cos(a) * L * 0.36, u) + np.outer(np.sin(a) * r * k, o if i % 2 else w),
            t * (0.4 + 0.6 * k),
            3,
            True,
        )
        emit(name, "gold", V, F, CW, GOLD)


# leather cord with beads and a tooth
P = neckpath(40, 0.088, 1.412, 0.075, 0.006)
V, F = pipe(P, 0.0045, 5, True)
emit("kroko", "cloth", V, F, CW, lin("#4a2b1d"))
fr = P[np.argmin(P[:, 1] + P[:, 2])]
for j, i in enumerate(np.argsort(np.linalg.norm(P - fr, axis=1))[1:9]):
    V, F = orb(P[i] - A3(0, 0.004, 0), 0.0105, 8, 6)
    emit("kroko", "gloss", V, F, CW, [lin("#e8c48a"), TEAL][(j // 2) % 2])
V, F = pipe(
    [
        fr + A3(0, -0.004, 0.008),
        fr + A3(0, -0.008, -0.014),
        fr + A3(0.004, -0.008, -0.034),
        fr + A3(0.012, -0.006, -0.052),
    ],
    [0.007, 0.012, 0.009, 0.001],
    8,
)
emit("kroko", "gloss", V, F, CW, WHITE)
# gear.chain: chunky links with a sun medallion
P = neckpath(34, 0.087, 1.415, 0.200, 0.008)
links("gear.chain", P, 0.0120, 0.0056)
c = P[np.argmin(P[:, 2])] + A3(0, 0, -0.052)
c[1] = front(0.0, c[2], base, 0.014)[1]
Q = 1.35  # medallion scale
V, F = spin(
    [
        (0, -0.006),
        (0.036 * Q, -0.006),
        (0.040 * Q, 0),
        (0.036 * Q, 0.006),
        (0.030 * Q, 0.006),
        (0.028 * Q, 0.003),
        (0, 0.003),
    ],
    22,
    c,
    (0, -1, 0),
)
emit("gear.chain", "gold", V, F, CW, GOLD)
V, F = orb(c + A3(0, -0.003, 0), (0.013 * Q, 0.008, 0.013 * Q), 10, 4, (0, -1, 0), 90)
emit("gear.chain", "gold", V, F, CW, ORANGE)
for a in np.arange(8) * TAU / 8:
    u, v = A3(math.sin(a), 0, math.cos(a)) * Q, A3(math.cos(a), 0, -math.sin(a)) * Q
    q = c + A3(0, -0.0035, 0)
    V = np.array(
        [q + u * 0.015 + v * 0.0045, q + u * 0.015 - v * 0.0045, q + u * 0.027, q + u * 0.018 + A3(0, -0.004, 0)]
    )
    emit(
        "gear.chain",
        "gold",
        V,
        outward(V, np.array([(0, 1, 3), (1, 2, 3), (2, 0, 3)]), q + u * 0.018 + A3(0, 0.01, 0)),
        CW,
        ORANGE,
        flat=True,
    )

HW = rigid("head")


def shades():
    zc, y0, n = 1.834, -0.207, 40
    f = np.arange(n) * TAU / n
    e = 2 / 3.6
    hw, hh = 0.071, 0.057
    ox = np.sign(np.cos(f)) * np.abs(np.cos(f)) ** e
    oz = np.sign(np.sin(f)) * np.abs(np.sin(f)) ** e
    EX = EYE[0] - 0.007
    lx = lambda r: EX + hw * r * ox * (1 + 0.10 * oz) + 0.004 * oz * r
    lz = lambda r: zc + hh * r * oz + 0.007 * r * ox * (oz > 0) - 0.005 * r * (1 - ox) * (oz < 0)
    yc = lambda x: y0 + 1.44 * x**2
    place = lambda V: V

    def put(V, F, c, m="gloss"):
        emit("gear.shades", m, place(V), F, HW, c)

    for s in (1, -1):
        P = np.array([np.stack([lx(r), yc(lx(r)), lz(r)], 1) for r in (0.02, 0.25, 0.5, 0.75, 1.0)])
        V, F = grid(P, False, True)
        t = (V[:, 2] - zc) / hh
        c = mix(
            mix(np.tile(lin("#ff9a3c"), (len(V), 1)), lin("#c23a8c"), sstep(t, -0.9, -0.1)),
            lin("#141a5a"),
            sstep(t, -0.35, 0.75),
        )
        V, F = mir(V, outward(V, F, A3(0.08, 0, zc)), s)
        X = place(V)
        put(V, F, lambda p: c[[np.argmin(((X - q) ** 2).sum(1)) for q in p]], "lens")
        P = np.stack([lx(1), yc(lx(1)), lz(1)], 1)
        o = np.stack([ox * 0.7, 0 * ox, oz], 1)
        o /= np.linalg.norm(o, axis=1)[:, None]
        put(*mir(*band(P - o * 0.002, o, (0, 1, 0), 0.016, 0.0125), s), INK)
        hx = EX + hw * 1.14
        P = spline(
            [
                (hx - 0.012, yc(hx) + 0.004, zc + 0.026),
                (EYE[0] + 0.080, -0.15, zc + 0.024),
                (max(EYE[0] + 0.066, K["cran"][0] + 0.016), -0.03, zc + 0.014),
                (K["cran"][0] + 0.015, 0.06, zc - 0.004),
                (K["cran"][0] + 0.006, 0.10, zc - 0.030),
            ],
            12,
        )
        put(
            *mir(*band(P, np.tile(A3(1, 0, 0), (12, 1)), (0, 0, 1), np.linspace(0.020, 0.012, 12), 0.008, False), s),
            INK
        )
        # side glass: wraps back to the temple, so the eye is covered from the side, from below and from behind
        u = np.linspace(0, 1, 9)
        side = spline([(hx - 0.006, yc(hx) - 0.002, 0), (EYE[0] + 0.079, -0.150, 0), (EYE[0] + 0.074, -0.062, 0)], 9)
        top, low = zc + 0.034 - 0.016 * u, zc - 0.046 + 0.022 * u**1.4 - 0.012 * np.sin(np.pi * u)
        P = np.array(
            [
                np.stack([side[:, 0] + 0.006 * np.sin(np.pi * k), side[:, 1], low + (top - low) * k], 1)
                for k in np.linspace(0, 1, 6)
            ]
        )
        V, F = grid(P)
        t2 = (V[:, 2] - zc) / hh
        c2 = mix(
            mix(np.tile(lin("#ff9a3c"), (len(V), 1)), lin("#c23a8c"), sstep(t2, -0.9, -0.1)),
            lin("#141a5a"),
            sstep(t2, -0.35, 0.75),
        )
        V, F = mir(V, outward(V, F, A3(0, -0.1, zc)), s)
        put(V, F, lambda p, V=V, c2=c2: c2[[np.argmin(((V - q) ** 2).sum(1)) for q in p]], "lens")
        edge = np.concatenate(
            [
                np.stack([side[:, 0], side[:, 1], low], 1),
                np.stack(
                    [np.full(4, side[-1, 0]), np.full(4, side[-1, 1]), np.linspace(low[-1] + 0.008, top[-1], 4)], 1
                ),
            ]
        )
        put(
            *mir(
                *band(
                    edge,
                    np.tile(A3(1, 0, 0), (13, 1)),
                    np.concatenate([np.tile(A3(0, 0, 1), (9, 1)), np.tile(A3(0, 1, 0), (4, 1))]),
                    0.011,
                    0.009,
                    False,
                ),
                s
            ),
            INK
        )
    P = spline([(-0.022, yc(0.02), zc + 0.020), (0, y0 - 0.003, zc + 0.026), (0.022, yc(0.02), zc + 0.020)], 7)
    put(*band(P, np.tile(A3(0, -1, 0), (7, 1)), (0, 0, 1), 0.014, 0.009, False), INK)


shades()


def headphones():
    N_ = "gear.headphones"
    a = np.linspace(0, math.pi, 25)
    hx = K["cran"][0] + 0.030
    y = 0.035
    P = np.stack([hx * np.cos(a), np.full(25, y), 1.765 + (K["cran"][2] + 0.024) * np.sin(a)], 1)
    o = np.stack([np.cos(a), 0 * a, np.sin(a)], 1)
    emit(N_, "gloss", *band(P, o, (0, 1, 0), 0.034, 0.012, False), HW, INK)
    k = slice(6, 19)
    emit(N_, "cloth", *band(P[k] - o[k] * 0.007, o[k], (0, 1, 0), 0.042, 0.010, False), HW, ORANGE)
    for s in (1, -1):
        c = A3(s * (hx - 0.014), y - 0.002, 1.748)
        ax = A3(s, 0, 0.04)
        for m, col, seg, prof in (
            (
                "cloth",
                lin("#2a2745"),
                22,
                [(0.030, -0.014), (0.052, -0.014), (0.060, -0.004), (0.058, 0.010), (0.044, 0.014)],
            ),
            (
                "gloss",
                lin("#0fc4c0"),
                22,
                [(0.050, 0.010), (0.054, 0.014), (0.054, 0.030), (0.047, 0.038), (0.030, 0.038)],
            ),
            ("gloss", INK, 18, [(0.031, 0.036), (0.031, 0.041), (0.024, 0.043), (0, 0.043)]),
            ("gloss", ORANGE, 12, [(0.014, 0.0425), (0.014, 0.046), (0, 0.046)]),
        ):
            emit(N_, m, *spin(prof, seg, c, ax), HW, col)


headphones()


def snapback():  # worn backwards
    N_ = "gear.cap"
    c, r = A3(0, 0.040, 1.775), A3(K["cran"][0] + 0.022, K["cran"][1] + 0.012, K["cran"][2] + 0.030)
    V, F = orb(c, r, 36, 16, (0, 0, 1), 100)
    ed = (
        lambda p: p[:, 2]
        - (1.822 - 0.32 * (p[:, 1] - 0.03))
        - 0.02 * np.exp(-(((np.abs(p[:, 0]) - 0.09) / 0.05) ** 2)) * (p[:, 1] < 0)
    )
    V, F = keep(*cut(V, F, ed), ed)
    bd = lambda p: ed(p) - 0.020
    pan = lambda p: np.abs(p[:, 0]) - 0.085 + 0.10 * p[:, 1]
    V, F = cut(V, F, bd)
    V, F = cut(V, F, pan)
    sheet(
        N_,
        V,
        F,
        HW,
        (lambda q: np.where(bd(q) < 0, 1, np.where(pan(q) < 0, 2, 0)), [NAVY, ORANGE, lin("#0fb5b8")]),
        lambda p: ell(p, c, r),
        0.008,
    )
    emit(N_, "cloth", *orb(c + A3(0, 0, r[2]), (0.012, 0.012, 0.007), 10, 4, (0, 0, 1), 90), HW, ORANGE)
    P = []
    for t in np.linspace(-1, 1, 17):
        x = t * r[0] * 0.80
        yb = c[1] + r[1] * math.sqrt(max(0, 1 - (x / r[0]) ** 2)) * 0.985
        L = 0.115 * (1 - abs(t) ** 3.2) + 0.004
        P.append(
            [(x, yb + L * u - 0.006, 1.832 - 0.32 * (yb + L * u - 0.03) - 0.030 * t * t) for u in np.linspace(0, 1, 5)]
        )
    V, F = grid(np.array(P))
    F = outward(V, F, A3(0, 0.2, 1))
    sheet(N_, V, F, HW, ORANGE, None, 0.009, N=vnormals(V, F))


snapback()


def crown():
    N_ = "gear.crown"
    n, k = 40, 5
    a = np.arange(n) * TAU / n
    R = K["cran"][0] * 0.80
    th, ph = D(9), D(-7)
    tips = 0.040 + 0.052 * (np.abs(((a * k / TAU) % 1) * 2 - 1)) ** 1.15

    def place(V):
        x, y, z = V.T
        x, z = x * math.cos(th) + z * math.sin(th), -x * math.sin(th) + z * math.cos(th)
        y, z = y * math.cos(ph) - z * math.sin(ph), y * math.sin(ph) + z * math.cos(ph)
        return np.stack([x, y, z], 1) + A3(0.004, 0.052, 1.765 + K["cran"][2] * 0.80)

    ring = lambda r, z: np.stack([r * np.sin(a), r * 1.06 * np.cos(a), np.broadcast_to(z, n)], 1)
    out, inn = [ring(R, 0), ring(R * 1.02, 0.03), ring(R * 1.10, tips)], [
        ring(R * 1.10 - 0.008, tips),
        ring(R - 0.008, 0),
    ]
    for P, side in ((out, "o"), (inn, "i"), ([out[-1], inn[0]], "t")):
        V, F = grid(np.array(P), False, True)
        F = outward(V, F, A3(0, 0, 0.03) if side != "t" else A3(0, 0, -9))
        F = F[:, ::-1] if side == "i" else F
        emit(N_, "gold", place(V), F, HW, GOLD)
    for z in (0.004, 0.030):
        V, F = pipe(ring(R * 1.02 + 0.002, z)[::2], 0.0055, 5, True)
        emit(N_, "gold", place(V), F, HW, GOLD * 0.85)
    for i in range(k):
        b = TAU * i / k
        r = R * 1.10
        V, F = orb((r * math.sin(b), r * 1.06 * math.cos(b), 0.097), 0.0095, 8, 6)
        emit(N_, "gold", place(V), F, HW, GOLD)
        b += TAU / k / 2
        V, F = orb((R * 1.02 * math.sin(b), R * 1.081 * math.cos(b), 0.017), 0.009, 6, 4)
        emit(N_, "gloss", place(V), F, HW, [lin("#19e3d6"), PINK, lin("#38b6ff"), PINK, lin("#19e3d6")][i], flat=True)


crown()


def board():  # nose towards +X, deck at z = 0
    zc = lambda x: 0.13 * np.clip((x - 0.25) / 0.95, 0, 1) ** 2.2 + 0.035 * np.clip((-x - 0.5) / 0.5, 0, 1) ** 2
    hw = (
        lambda x: 0.245
        * np.clip(1 - np.abs((x - 0.02) / np.where(x > 0.02, 1.16, 0.98)) ** np.where(x > 0.02, 2.1, 3.4), 0, 1) ** 0.62
    )
    xs = np.clip(0.10 + 1.06 * np.sin(np.linspace(-math.pi / 2, math.pi / 2, 29)), -0.955, 1.175)
    prof = [(0, 0), (0.55, 0), (0.86, -0.004), (0.97, -0.013), (1, -0.024), (0.95, -0.036), (0.75, -0.046), (0, -0.050)]
    prof += [(-a, b) for a, b in prof[-2:0:-1]]
    P = np.array([[(x, hw(x) * a, zc(x) + b * (1 if abs(x - 0.1) < 1.04 else 0.35)) for a, b in prof] for x in xs])
    V, F = grid(P, False, True)
    F = outward(V, F, A3(0.1, 0, -0.02))
    ay = lambda p: np.abs(p[:, 1])
    line = lambda p: ay(p) - 0.008
    rail = lambda p: p[:, 2] - zc(p[:, 0]) + 0.0245
    fr, bk = lambda p: p[:, 0] + ay(p) * 0.7, lambda p: p[:, 0] + ay(p) * 0.5
    for q in (
        [line, rail]
        + [(lambda p, a=a: fr(p) - a) for a in (0.52, 0.60, 0.68)]
        + [(lambda p, a=a: bk(p) + a) for a in (0.66, 0.72)]
    ):
        V, F = cut(V, F, q, 0.06)
    cls = lambda c: np.where(
        rail(c) < 0,
        5,
        np.where(
            (fr(c) > 0.52) & (fr(c) < 0.60),
            1,
            np.where(
                (fr(c) > 0.60) & (fr(c) < 0.68),
                2,
                np.where((bk(c) < -0.66) & (bk(c) > -0.72), 3, np.where(line(c) < 0, 4, 0)),
            ),
        ),
    )
    gr = lambda p: mix(np.tile(lin("#12c4c4"), (len(p), 1)), lin("#2a2f9c"), sstep(p[:, 0], -0.9, 0.55))
    emit("gear.board", "gloss", V, F, rigid("board"), (cls, [gr, ORANGE, GOLD, PINK, WHITE, lin("#f0ece2")]))
    for y, x in ((0, -0.80), (0.12, -0.68), (-0.12, -0.68)):  # fins
        V = np.array([(x + 0.07, y, -0.035), (x - 0.05, y, -0.035), (x - 0.07, y, -0.13), (x - 0.04, y, -0.13)])
        V = np.concatenate([V + A3(0, 0.005, 0), V - A3(0, 0.005, 0)])
        F = tris(np.array([(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]))
        bad = (fnorm(V, F) * (V[F].mean(1) - V.mean(0))).sum(1) < 0
        F[bad] = F[bad][:, ::-1]
        emit("gear.board", "gloss", V, F, rigid("board"), ORANGE, flat=True)


board()

# Fit check: how far does the skin poke through head gear?
for n in ("gear.shades", "gear.headphones", "gear.cap", "gear.crown"):
    P = np.concatenate([p[0] for m in PARTS[n].values() for p in m])
    d = headf(P)
    print("FIT %-16s deepest point %.0f mm, below skin %.0f %%" % (n, d.min() * 1000, (d < -0.002).mean() * 100))

# Write
kroko_gestures.free_shades(PARTS, BI)
meshes, tri = {}, {}
for n in (
    "kroko",
    "gear.shades",
    "gear.headphones",
    "gear.cap",
    "gear.chain",
    "gear.crown",
    "gear.jacket2",
    "gear.board",
):
    meshes[n] = []
    for m, ps in PARTS[n].items():
        k, Fs = 0, []
        for p in ps:
            Fs.append(p[5] + k)
            k += len(p[0])
        F = np.concatenate(Fs)
        X = [np.concatenate([p[i] for p in ps]) for i in range(5)]
        F = F[np.linalg.norm(fnorm(X[0], F), axis=1) > 1e-10]
        assert len(X[0]) < 65536
        meshes[n].append((m, *X, F))
    tri[n] = sum(len(p[6]) for p in meshes[n])
# The shirt sleeves and sides are a mesh of their own, so the stage can hide them under the blazer
rest = []
for m, *X, F in meshes["kroko"]:
    c = X[0][F].mean(1)
    hid = (m == "cloth") & (c[:, 2] > 0.9) & (np.abs(c[:, 0]) > 0.19) & (blazerf(c) < -0.003)
    if hid.any():

        def part(F):
            u, i = np.unique(F, return_inverse=True)
            return (m, *[x[u] for x in X], i.reshape(-1, 3))

        meshes["kroko.sleeves"] = [part(F[hid])]
        rest.append(part(F[~hid]))
    else:
        rest.append((m, *X, F))
meshes["kroko"] = rest
clips = kroko_anim.build(BO, dict(U=U, V=Vh, N=Nh))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
write_glb(OUT, "kroko_rig", BO, meshes, MATS, clips)
write_glb(OUT.replace(".glb", "-lite.glb"), "kroko_rig", BO, kroko_lod.simplify(meshes, BO), kroko_lod.MATS, clips)
print("KROKO triangles", sum(tri.values()), tri, "size", os.path.getsize(OUT) // 1024, "kB")
if "--cost" in ARG:
    print(sorted(((v, k) for k, v in COST.items()), reverse=True)[:28])
