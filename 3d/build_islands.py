# Builds one island model per topic: warm places by the sea for English, geometric machines for maths.
# Usage: Blender -b --factory-startup -P 3d/build_islands.py -- [--only s1,m3,...] [--overview NAME] [--no-export]
#   -> 3d/models/islands-en-w1.glb, 3d/models/islands-ma-w1.glb
#   Afterwards pack the files for the web (3d/pack_models.mjs).
#   --overview NAME also renders shots/islands/NAME.webp: all built islands at the same scale plus a row 120 px wide each.
# Blender axes: Z up, front is -Y (glTF +Z). Waterline z = 0, usual floor z = 0.5.
# Moving parts are child nodes: spin.* turns around its Blender z axis (glTF y), swing.* around its x axis, bob.* moves up and down.
import os, sys, math, json, struct, random, argparse, subprocess, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
import build_world as W
from build_world import *

ROOT = os.path.normpath(os.path.join(HERE, ".."))
MODELS = os.path.join(HERE, "models")
FILES = {"en-w1": ["s%d" % i for i in range(1, 13)] + ["en-finale"], "ma-w1": ["m%d" % i for i in range(1, 13)] + ["ma-finale"]}

# English: sun-bleached wood, terracotta and sand. Maths: cool slabs with exact edges.
TERRA, TERRAD, CORAL, BLOND, PLASTER = map(lin, ("#c8613f", "#8a3f3c", "#ee8a5e", "#d9a878", "#f7e3c4"))
STONE, STONED, BRICK = map(lin, ("#c79f86", "#7d5a6b", "#a5503f"))
SLATE, SLATEL, ICE, INDIGO = map(lin, ("#3a3f8c", "#5b67c4", "#c4d2ff", "#262a6b"))
LEAF, LEAFD = lin("#2fb98c"), lin("#0b6d6c")


# ------------------------------------------------------------ containers
BUDGET = 2500   # triangles per island including moving parts, sized for a Raspberry Pi 4 (ADR 21)


class Lean(Template):
    """Template that spends few triangles: coarse tubes and balls, bevels only on large parts."""
    def tube(s, mat, pts, r=.03, col=WHITE, m=None, seg=6, closed=False):
        q = max(r) if hasattr(r, "__len__") else r
        neon = mat.startswith("neon.")
        super().tube(mat, pts, r, col, m, min(seg, (3 if q < .07 else 4) if neon else 3 if q < .035 else 4 if q < .08 else 7), closed)

    def ball(s, mat, c, r, col=WHITE, m=None, seg=10, rings=7):
        q = max(r) if hasattr(r, "__len__") else r
        a, b = (6, 4) if q < .15 else (7, 5) if q < .3 else (9, 7)
        super().ball(mat, c, r, col, m, min(seg, a), min(rings, b))

    def prism(s, mat, P, z0, z1, col, m=None, ch=.03, top=None, bot=False):
        big = np.ptp(np.asarray(P, float), axis=0).max() > .5 and ch >= .03
        super().prism(mat, P, z0, z1, col, m, ch if big else 0, top, bot)

    def box(s, mat, w, d, h, col, m=None, ch=.02, r=0.0, bot=False, top=None):
        s.prism(mat, rect(w, d, r, 1 if r < .15 else 2), 0, h, col, m, ch, top, bot)

    def lathe(s, mat, prof, n, col, m=None):
        q = max(p[0] for p in prof)
        super().lathe(mat, prof, min(n, 6 if q < .2 else 8 if q < .45 else 12), col, m)


def palm(t, m, h=3.3, lean=.7, n=7, seed=1, L=1.45, detail=5):
    """Light palm: five trunk segments, one row of leaflet pairs per leaf."""
    rnd = random.Random(seed)
    P = [(lean * (i / 5) ** 1.7, 0, h * i / 5) for i in range(6)]
    t.rings("matt", [[(p[0] + x, y, p[2]) for x, y in circ(.17 - .02 * i, 5)] for i, p in enumerate(P)], [lin("#5b4260"), lin("#8d6a72")] * 3, m, top=False)
    top = np.array(P[-1])
    dark, mid, tip = lin("#0b6d6c"), lin("#1cb091"), lin("#7ceaa6")
    for f in range(7):
        a = TAU * f / 7 + rnd.uniform(-.16, .16)
        up, ln = rnd.uniform(.38, .62) if f % 2 else rnd.uniform(.75, 1), L * rnd.uniform(.9, 1.1)
        d, w = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
        sp = lambda u: top + d * ln * (u - .12 * u * u) + np.array([0, 0, ln * (up * u - (up + .52) * u * u)])
        V, F, C = [], [], []
        for i in range(5):
            u0, u1 = i / 5, (i + 1) / 5
            wd = ln * .30 * math.sin(math.pi * min(1, .2 + .74 * u0)) ** .8
            for sg in (1, -1):
                b = len(V)
                V += [sp(u0), sp(u1), sp(min(1.0, u1 + .16)) + sg * w * wd - np.array([0, 0, wd * .42])]
                F.append((b, b + 1, b + 2) if sg > 0 else (b, b + 2, b + 1))
                C += [mix(dark, mid, u0), mix(dark, mid, u1), mix(mid, tip, .35 + .65 * u0)]
        t.add("leaf", V, F, np.array(C), m)


class Isle:
    """A template with moving children."""
    def __init__(s, key):
        s.key, s.t, s.moving = key, Lean("isle." + key), []

    def part(s, name, m):
        t = Lean(name)
        s.moving.append((t, m))
        return t

    def done(s):
        root = s.t.done()
        for t, m in s.moving:
            o = t.done()
            o.parent = root
            o.matrix_local = m
        bake(root)
        return root


# ------------------------------------------------------------ baked light
def soup(o):
    """Loose triangles in island space: corner positions, normals, colours, material names."""
    me, A = o.data, np.array(o.matrix_local)
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    L, mi = np.empty(n * 3, int), np.empty(n, int)
    me.loop_triangles.foreach_get("loops", L); me.loop_triangles.foreach_get("material_index", mi)
    lv = np.empty(len(me.loops), int); me.loops.foreach_get("vertex_index", lv)
    nr = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get("vector", nr)
    c = np.empty(len(me.vertices) * 4, np.float32); me.color_attributes["Col"].data.foreach_get("color", c)
    P = coords(me)[lv[L]] @ A[:3, :3].T + A[:3, 3]
    N = nr.reshape(-1, 3)[L] @ A[:3, :3].T
    names = np.array([m.name.split(".0")[0] for m in me.materials])[mi]
    P, N, C = P.reshape(-1, 3, 3), N.reshape(-1, 3, 3).astype(float), c.reshape(-1, 4)[lv[L], :3].reshape(-1, 3, 3).astype(float)
    ok = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) > 1e-7
    return P[ok], N[ok], C[ok], names[ok]


def refine(P, N, C, names, room):
    """Cut large lit floors so that they can hold a baked shadow."""
    P, N, C, names = list(P), list(N), list(C), list(names)
    edge = lambda p: np.linalg.norm(p - np.roll(p, -1, 0), axis=1)
    wants = lambda i: edge(P[i]).max() if names[i] in ("matt", "gloss") and N[i][:, 2].min() > .7 else 0
    size = [wants(i) for i in range(len(P))]
    while room > 0:
        i = int(np.argmax(size))
        if size[i] < .8: break
        a = int(np.argmax(edge(P[i]))); b, c = (a + 1) % 3, (a + 2) % 3
        for X in (P, N, C):
            t, h = X[i], (X[i][a] + X[i][b]) / 2
            X[i] = np.array([t[a], h, t[c]]); X.append(np.array([h, t[b], t[c]]))
        names.append(names[i]); size[i] = wants(i); size.append(wants(len(P) - 1)); room -= 1
    return np.array(P), np.array(N), np.array(C), np.array(names)


def bake(root):
    """Contact shadows and the glow of the neon go into the vertex colours; the game draws no shadows.
    Folds gold into gloss and leaves into matt (with real back sides) to keep one mesh per kind of surface."""
    family = [root, *root.children]
    parts = [list(soup(o)) for o in family]
    for q in parts:
        P, N, C, k = q
        k = np.where(k == "gold", "gloss", k)
        f = k == "leaf"
        q[:] = np.concatenate([P, P[f][:, ::-1]]), np.concatenate([N, -N[f][:, ::-1]]), np.concatenate([C, C[f][:, ::-1]]), np.concatenate([np.where(f, "matt", k), np.full(f.sum(), "matt")])
    parts[0] = list(refine(*parts[0], min(420, BUDGET - sum(len(q[0]) for q in parts))))
    solid = np.concatenate([q[0][~np.char.startswith(q[3].astype(str), "neon.")] for q in parts])
    tree = BVHTree.FromPolygons([tuple(v) for v in solid.reshape(-1, 3)], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(len(solid))])
    E, Q = [], []
    for P, N, C, k in parts:
        for name in set(k):
            if not name.startswith("neon."): continue
            T = P[k == name]
            E.append(T.mean(1)); a = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2
            Q.append(a[:, None] * lin(NEON[name[5:]]))
    E, Q = np.concatenate(E), np.concatenate(Q)
    i = np.arange(20) + .5
    z, a = np.sqrt(1 - i / 20), i * 2.39996
    rays = np.stack([np.sqrt(i / 20) * np.cos(a), np.sqrt(i / 20) * np.sin(a), z], 1)
    for o, (P, N, C, k) in zip(family, parts):
        lit = ~np.char.startswith(k.astype(str), "neon.")
        seen, out = {}, C.copy()
        for f in np.nonzero(lit)[0]:
            mid = P[f].mean(0)
            for v in range(3):
                n = N[f][v] / max(1e-9, np.linalg.norm(N[f][v]))
                key = (*np.round(P[f][v], 3), *np.round(n, 2))
                if key not in seen:
                    d = mid - P[f][v]
                    p = P[f][v] + d * min(.3, .05 / max(1e-9, np.linalg.norm(d))) + n * .02
                    u = np.cross(n, (1, 0, 0) if abs(n[0]) < .8 else (0, 1, 0)); u /= np.linalg.norm(u)
                    R = rays @ np.array([u, np.cross(n, u), n])
                    shut = 0
                    for w in R:
                        hit = tree.ray_cast(Vector(p), Vector(w), 1.7)
                        if hit[0] is not None: shut += 1 - .55 * hit[3] / 1.7
                    L = E - p
                    d2 = (L * L).sum(1)
                    fall = np.maximum(0, (L @ n) / np.sqrt(d2) * .8 + .2) / (d2 + .06)
                    seen[key] = .40 + .60 * (1 - shut / 20) ** 1.2, np.minimum(.32, (Q * fall[:, None]).sum(0) * .20)
                shade, glow = seen[key]
                out[f][v] = np.minimum(1, C[f][v] * shade + (C[f][v] * .8 + .03) * glow)
        A = np.array(o.matrix_local.inverted())
        kinds = sorted(set(k))
        me = bpy.data.meshes.new(o.name)
        me.from_pydata((P.reshape(-1, 3) @ A[:3, :3].T + A[:3, 3]).tolist(), [], np.arange(len(P) * 3).reshape(-1, 3).tolist())
        setcol(me, out.reshape(-1, 3))
        for q in kinds: me.materials.append(M[q])
        me.polygons.foreach_set("material_index", [kinds.index(q) for q in k])
        me.polygons.foreach_set("use_smooth", [True] * len(P))
        me.normals_split_custom_set((N.reshape(-1, 3) @ A[:3, :3].T).tolist())
        me.update()
        o.data = me


# ------------------------------------------------------------ shared kit
def off(P, d):
    """Like offset(), but d may differ per corner."""
    P = np.asarray(P, float)
    return P + (offset(P, 1.0) - P) * np.broadcast_to(np.asarray(d, float), len(P))[:, None]


def flat(P, z):
    return np.c_[np.asarray(P, float), np.full(len(P), z)]


def tri_cap(t, mat, P, z, col):
    t.add(mat, flat(P, z), [tuple(range(len(P)))], col)


def land(t, P, neon, top=SAND, edge=SANDD, low=ROCK, seed=1, h=.5, j=.05):
    """Natural shore: faceted rock, ledge, flat top. Works for concave outlines too."""
    rnd = np.random.default_rng(seed)
    n = len(P)
    ring = lambda d, z, k=0.0, dz=0.0: np.c_[off(P, d + rnd.uniform(-k, k, n)), z + rnd.uniform(-dz, dz, n)]
    c = ring(-.04, h * .5, j, .04)
    t.rings("matt", [ring(0, -.35), ring(.04, .02, j, .02), c], [low * .6, low, mix(low, edge, .35)], top=False)
    d = ring(-.12, h * .8, .015, .015)
    t.rings("matt", [c, d], [edge * .75, edge], top=False)
    e = ring(-.26, h)
    t.rings("matt", [d, e], [edge, top * .9], top=False)
    t.add("matt", e, [tuple(range(n))], top)
    t.tube(neon, flat(off(P, .14), .035), .032, seg=5, closed=True)


def quay(t, P, neon, top=STONE, side=STONED, h=.5):
    """Built harbour wall: straight sides, bright coping."""
    t.prism("matt", P, -.35, h - .1, side, ch=0)
    t.prism("matt", offset(P, .06), h - .12, h, top, ch=.03, top=top * .92, bot=True)
    t.tube(neon, flat(offset(P, .13), .035), .032, seg=5, closed=True)


def slab(t, P, neon, col=SLATE, top=INDIGO, line=SLATEL, h=.5):
    """Maths base: floating plate with a recessed light line and an inlaid border."""
    P = np.asarray(P, float)
    t.prism("matt", offset(P, -.16), -.35, .2, NIGHT, ch=0)
    t.prism("gloss", P, .17, h, col, ch=.045, top=top, bot=True)
    a, b, n = offset(P, -.20), offset(P, -.26), len(P)
    for i in range(n):
        k = (i + 1) % n
        t.add("matt", [(*a[i], h + .005), (*a[k], h + .005), (*b[k], h + .005), (*b[i], h + .005)], [(0, 1, 2, 3)], line)
    t.tube(neon, flat(offset(P, .10), .035), .032, seg=5, closed=True)


def piles(t, pts, h=.45, r=.085, col=WOODD):
    for x, y in pts:
        t.lathe("matt", [(r, -.6), (r, h)], 7, col, at(x, y))


def planks(t, w, d, m, n, col=WOOD, th=.06):
    """Deck of n boards across x; origin in the centre, top at th."""
    s = w / n
    for i in range(n):
        t.box("matt", s * .94, d, th, col * (1, .84, .93)[i % 3], m @ at(-w / 2 + s * (i + .5)), 0, bot=True)


def railing(t, pts, h=.42, col=CREAM, step=1, mat="matt"):
    pts = [np.array(p, float) for p in pts]
    for p in pts[::step]:
        t.tube(mat, [p, p + (0, 0, h)], .022, col, seg=4)
    t.tube(mat, [p + (0, 0, h) for p in pts], .026, col, seg=5)
    t.tube(mat, [p + (0, 0, h * .55) for p in pts], .014, col, seg=4)


def lantern(t, m, h=1.7, mat=WI, col=DEEP):
    t.lathe("matt", [(.13, 0), (.13, .08), (.05, .14), (.035, h - .1), (.09, h - .04), (.09, h)], 7, col, m)
    t.ball(mat, (0, 0, h + .12), .14, m=m, seg=9, rings=6)
    t.lathe("matt", [(.10, h + .23), (.001, h + .34)], 7, col, m)


def bush(t, m, r=.3):
    t.ball("matt", (0, 0, r * .7), r, lambda a: mix(LEAF, LEAFD, a / 150), m, 8, 5)


def agave(t, m, r=.5, n=9):
    for i in range(n):
        a = TAU * i / n
        q = r * (1 if i % 2 else .8)
        up = .75 if i % 2 else 1.15
        d, w = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0]) * .075
        V = [d * .04 - w, d * .04 + w, d * q * .55 + w + (0, 0, q * up * .7), d * q * .55 - w + (0, 0, q * up * .7), d * q + (0, 0, q * up)]
        t.add("leaf", V, [(0, 1, 2, 3), (3, 2, 4)], np.array([LEAFD, LEAFD, LEAF, LEAF, lin("#a8f0b0")]), m)


def topiary(t, m, kind="cone", h=1.3):
    """Clipped trees for the maths world: cone, ball or cube on a thin stem in a square tub."""
    t.box("matt", .42, .42, .26, SLATEL, m, .03)
    c0, c1 = lin("#0c5f78"), lin("#2fd0b4")
    if kind == "cone":
        t.lathe("matt", [(.30, .3), (.001, h)], 6, c1 * .75, m)
    elif kind == "balls":
        t.tube("matt", [(0, 0, .2), (0, 0, h)], .035, WOODD, m, 5)
        for z, r in ((.52, .27), (.95, .20), (1.26, .13)):
            t.ball("matt", (0, 0, z * h / 1.3), r, lambda a: mix(c1, c0, a / 150), m, 8, 6)
    else:
        t.tube("matt", [(0, 0, .2), (0, 0, h)], .035, WOODD, m, 5)
        t.box("matt", .5, .5, .5, c0 * 1.5, m @ at(0, 0, h - .5, 0), .05, bot=True, top=c1)


def crystal(t, m, h=.8, col=LILAC):
    for x, y, k, a in ((0, 0, 1, 0), (.17, .06, .62, 14), (-.15, .08, .5, -16)):
        t.lathe("gloss", [(.12 * k + .03, 0), (.15 * k + .03, h * k * .7), (.001, h * k)], 6, col, m @ at(x, y, 0, 0, 0, a))


# Signs on a 0.62 x 1 grid; tuples are dots (x, z)
def _oval(cx, cz, rx, rz, n=12):
    return [(cx + rx * math.cos(TAU * i / n), cz + rz * math.sin(TAU * i / n)) for i in range(n + 1)]


SIGNS = {
    "0": [_oval(.31, .5, .30, .5, 14)], "1": [[(.10, .76), (.36, 1), (.36, 0)]],
    "2": [[(.03, .76), (.12, .94), (.31, 1), (.50, .93), (.57, .75), (.48, .54), (.02, 0), (.60, 0)]],
    "3": [[(.03, .88), (.18, 1), (.42, .98), (.55, .80), (.47, .60), (.26, .53), (.48, .47), (.60, .27), (.48, .05), (.25, 0), (.02, .12)]],
    "4": [[(.44, 0), (.44, 1), (0, .30), (.62, .30)]],
    "5": [[(.55, 1), (.10, 1), (.06, .55), (.30, .63), (.52, .52), (.60, .30), (.50, .08), (.25, 0), (.02, .10)]],
    "6": [[(.50, .98), (.26, .86), (.07, .55), (.03, .28), (.14, .06), (.32, 0), (.52, .08), (.60, .29), (.50, .50), (.30, .56), (.08, .42)]],
    "7": [[(0, 1), (.60, 1), (.22, 0)]], "8": [_oval(.31, .76, .23, .24, 10), _oval(.31, .27, .29, .27, 12)],
    "+": [[(.02, .5), (.60, .5)], [(.31, .21), (.31, .79)]], "-": [[(.02, .5), (.60, .5)]], ".": [(.31, .5)], ":": [(.31, .72), (.31, .28)],
    "=": [[(.02, .64), (.60, .64)], [(.02, .36), (.60, .36)]],
    "(": [[(.45, 1.08), (.24, .82), (.17, .5), (.24, .18), (.45, -.08)]], ")": [[(.17, 1.08), (.38, .82), (.45, .5), (.38, .18), (.17, -.08)]],
    "?": [[(.05, .76), (.14, .94), (.32, 1), (.50, .92), (.56, .74), (.48, .58), (.32, .46), (.31, .28)], (.31, .04)],
    "!": [[(.31, 1), (.31, .30)], (.31, .04)], "v": [[(.0, .48), (.22, .14), (.66, .90)]],
}
SIGNS["9"] = [[(.62 - x, 1 - z) for x, z in SIGNS["6"][0]]]


def sign(t, mat, ch, m, r=.06, seg=5, dot=1.7):
    """Glyph in the x-z plane, 1 high, centred on x, standing on z = 0."""
    for s in SIGNS[ch]:
        if isinstance(s, tuple):
            t.ball(mat, (s[0] - .31, 0, s[1]), r * dot, m=m, seg=8, rings=6)
        else:
            loop = len(s) > 3 and math.dist(s[0], s[-1]) < 1e-6
            t.tube(mat, [(x - .31, 0, z) for x, z in (s[:-1] if loop else s)], r, m=m, seg=seg, closed=loop)


def bubble_outline(w, h, tail=.25, side=-1, r=.28):
    """Speech bubble as an outline in (x, z), centre at the origin; the tail points down to one side."""
    P = rect(w, h, r, 2)   # starts with the lower right corner, so the bottom edge closes the outline
    a, b = side * w * .10, side * w * .34
    x0, x1 = min(a, b), max(a, b)
    return P + [(x0, -h / 2), (side * w * .42, -h / 2 - tail), (x1, -h / 2)]


def bubble(t, m, w, h, neon, back=DEEP, tail=.35, side=-1, d=.16, r=.045):
    P = bubble_outline(w, h, tail, side)
    t.prism("matt", P, 0, d, back, m @ at(0, d / 2, 0, 0, 90), .03, bot=True)
    t.tube(neon, [(x, -d / 2 - .01, z) for x, z in offset(P, -.05)], r, m=m, closed=True)


def gear(t, mat, R, teeth, th, col, hub=NIGHT):
    """Toothed wheel around the z axis."""
    P = []
    for i in range(teeth):
        for k, q in ((-.32, .84), (-.17, 1), (.17, 1), (.32, .84)):
            a = TAU * (i + k) / teeth
            P.append((R * q * math.cos(a), R * q * math.sin(a)))
    t.prism(mat, P, 0, th, col, None, .02)
    t.prism("matt", circ(R * .62, 10), th * .8, th + .015, hub, None, 0)
    for i in range(5):
        t.box(mat, R * .13, R * .62, .05, col, at(0, 0, th, 72 * i) @ at(0, R * .31), .01)
    t.prism(mat, circ(R * .2, 10), th, th + .09, col, None, .02)


def hull(t, m, L=2.0, w=.42, col=CREAM, low=TERRA, inside=WOODD):
    """Small open boat, bow towards -y, floats with its waterline at 0.12."""
    U = np.linspace(0, 1, 8)
    hw = lambda u: w * (1 - max(0, (u - .3) / .7) ** 2.2) * (.86 + .14 * min(1, u * 4)) + .008
    y = lambda u: L * (.5 - u)
    sheer = lambda u: .34 + .16 * u * u
    keel = lambda u: .30 * max(0, (u - .6) / .4) ** 2
    lines = [[(hw(u) * a, y(u), keel(u) + (sheer(u) - keel(u)) * b) for u in U] for a, b in ((.0, 0), (.75, .25), (.96, .62), (1, 1))]
    for s in (1, -1):
        for (a, b), c in zip(zip(lines, lines[1:]), (low, low, col)):
            a, b = np.array(a) * (s, 1, 1), np.array(b) * (s, 1, 1)
            t.rings("gloss", [b, a] if s > 0 else [a, b], [c] * 2, m, top=False, closed=False)
    n = len(U)
    rim = [np.array(p) for p in lines[3]]
    t.add("matt", [p * (-1, 1, 1) - (0, 0, .1) for p in rim] + [p - (0, 0, .1) for p in rim[::-1]], [tuple(range(2 * n))], inside, m)
    back = [np.array(r[0]) for r in lines]
    t.add("gloss", back + [p * (-1, 1, 1) for p in back[1:][::-1]], [tuple(range(7))], col, m)
    for u in (.3, .6): t.box("matt", hw(u) * 1.9, .16, .04, BLOND, m @ at(0, y(u), sheer(u) - .06), 0, bot=True)
    t.tube("matt", [p * (-1, 1, 1) for p in rim] + rim[::-1], .022, WOOD, m, 4, True)


def person(t, m, neon, pose=0):
    """Lit figure of a grown-up size: dark cut-out with a neon outline and a name tag."""
    arm = [(.24, 1.20), (.30, .80), (.43, .84), (.37, 1.46)]
    dress = [(.05, 0), (.17, 0), (.18, .42), (.40, .46), (.25, .98), (.24, 1.20), (.31, .84), (.43, .87), (.37, 1.46)]
    plain = [(.04, 0), (.23, 0), (.24, .70)] + arm
    waving = [(.04, 0), (.23, 0), (.24, .70), (.24, 1.18), (.46, 1.40), (.50, 1.92), (.64, 1.92), (.62, 1.34), (.36, 1.50)]
    right = (plain, waving, dress)[pose]
    base = dress if pose == 2 else plain
    left = [(-x, z) for x, z in base[::-1]]
    P = right + [(.12, 1.56), (-.12, 1.56)] + left + ([] if pose == 2 else [(0, .66)])
    t.prism("matt", P, 0, .10, DEEP, m @ at(0, .05, 0, 0, 90), .015, bot=True)
    t.tube(neon, [(x, -.06, z) for x, z in P], .034, m=m, seg=5, closed=True)
    t.prism("matt", circ(.25, 10), 0, .10, DEEP, m @ at(0, .05, 1.86, 0, 90), .015, bot=True)
    t.tube(neon, [(x, -.06, 1.86 + z) for x, z in circ(.25, 10)], .034, m=m, seg=5, closed=True)
    if pose == 2: t.ball(neon, (.10, 0, 2.16), .10, m=m, seg=7, rings=5)
    t.box("matt", .34, .03, .19, CREAM, m @ at(0, -.075, 1.10), .01, bot=True)   # name tag
    t.box("matt", .34, .032, .05, TERRA, m @ at(0, -.077, 1.24), 0, bot=True)
    t.box("matt", .22, .034, .025, DEEP, m @ at(0, -.079, 1.155), 0, bot=True)
    t.box("matt", .5, .34, .06, WOODD, m @ at(0, 0, -.03), .015)


# ============================================================ English: Lighthouse Radio
def s1():
    """am / is / are: seaside promenade, photo booth and three lit figures with name tags."""
    I = Isle("s1"); t = I.t
    A = np.linspace(-14, 194, 13)
    outer = [(2.95 * math.cos(D(a)), -.35 + 2.95 * math.sin(D(a))) for a in A]
    tip = lambda s: [(s * (2.32 + .36 * math.cos(a)), -1.10 - .36 * math.sin(a)) for a in (D(35), D(90), D(145))]
    B = np.linspace(196, -16, 9)
    inner = [(1.80 * math.cos(D(a)), -.80 + 1.62 * math.sin(D(a))) for a in B]
    P = np.array(outer + tip(-1) + inner + tip(1)[::-1])
    land(t, P, OR, SAND, lin("#b98a80"), ROCK, 7)
    # boardwalk along the bay with a railing
    for i in range(len(B) - 1):
        q = [(r[0] * math.cos(D(a)), -.80 + r[1] * math.sin(D(a)), .56) for a, r in ((B[i], (2.05, 1.88)), (B[i], (2.62, 2.62)), (B[i + 1], (2.62, 2.62)), (B[i + 1], (2.05, 1.88)))]
        for k in (0, 1):
            f = lambda p, u: tuple(np.array(p[0]) * (1 - u) + np.array(p[1]) * u)
            u0, u1 = k * .5 + .02, k * .5 + .5
            t.add("matt", [f((q[0], q[3]), u0), f((q[1], q[2]), u0), f((q[1], q[2]), u1), f((q[0], q[3]), u1)], [(3, 2, 1, 0)], WOOD * (1, .82)[k])
    railing(t, [(2.02 * math.cos(D(a)), -.80 + 1.85 * math.sin(D(a)), .5) for a in B[1:-1]], .36, CREAM, 3)
    # photo booth
    b = at(-1.12, 1.50, .56, 8)
    t.box("matt", 1.7, 1.25, .1, TERRAD, b, .02)
    t.box("matt", 1.5, 1.05, 2.0, TEAL, b @ at(0, 0, .1), 0, r=.18)
    for x in (-.66, .62): t.box("matt", .1, .06, 1.9, CREAM, b @ at(x, -.52, .12), .01)
    t.box(WI, .74, .05, 1.62, WHITE, b @ at(-.2, -.515, .2), 0)
    for i in range(5): t.lathe("matt", [(.075, .62), (.06, 1.80)], 4, CORAL if i % 2 else TERRA, b @ at(-.50 + i * .105, -.56))
    t.tube("gloss", [(-.62, -.56, 1.82), (.22, -.56, 1.82)], .025, STEEL, b, 5)
    t.lathe("matt", [(.17, .1), (.17, .16), (.04, .2), (.04, .5), (.17, .54), (.17, .6)], 8, TERRA, b @ at(-.02, -.62, .0))
    for k in range(4):   # strip of pictures
        t.box("matt", .3, .04, .34, CREAM, b @ at(.40, -.53, .45 + k * .36), .01, bot=True)
        t.box("matt", .23, .045, .25, (DEEP, PETROL, TERRAD, VIOLET)[k], b @ at(.40, -.532, .50 + k * .36), 0, bot=True)
        t.add("matt", [(.40 + x, -.558, .66 + k * .36 + z) for x, z in circ(.055, 6)], [tuple(range(6))], PLASTER, b)
        t.box("matt", .13, .05, .06, PLASTER, b @ at(.40, -.535, .50 + k * .36), 0, bot=True)
    t.prism("matt", rect(1.72, 1.25, .25, 1), 2.1, 2.24, CREAM, b, .03, bot=True)
    t.tube(TQ, [(x, y, 2.08) for x, y in rect(1.62, 1.15, .22, 1)], .028, m=b, seg=5, closed=True)
    # camera on the roof
    c = b @ at(0, 0, 2.26)
    t.box("gloss", 1.15, .5, .72, TERRA, c, .05)
    t.box("matt", 1.17, .52, .2, CREAM, c @ at(0, 0, .27), 0)
    t.box("gloss", .42, .4, .2, TERRAD, c @ at(-.02, 0, .70), .04)
    l = c @ at(0, -.24, .37, 0, 90)
    t.lathe("gloss", [(.31, 0), (.31, .16), (.25, .2), (.22, .1, NIGHT), (.001, .06, NIGHT)], 14, DEEP, l)
    t.tube(GO, [(x, y, .19) for x, y in circ(.29, 14)], .035, m=l, seg=5, closed=True)
    t.box(WI, .22, .05, .14, WHITE, c @ at(.40, -.235, .52), 0, bot=True)
    # three figures: one, one, and one waving to the others
    person(t, at(.36, 1.50, .57, -2), OR, 0)
    person(t, at(1.34, 1.12, .57, -14), TQ, 2)
    person(t, at(2.20, .30, .57, -28), GO, 1)
    palm(t, at(-2.28, .55, .45, 170), 3.0, .5, 8, 4, 1.25, 7)
    palm(t, at(.55, 2.25, .45, 60), 3.6, .4, 8, 12, 1.25, 7)
    lantern(t, at(-2.32, -.72, .5), 1.45)
    return I


def s2():
    """isn't / aren't: harbour gate with a barrier and a big octagonal stop sign."""
    I = Isle("s2"); t = I.t
    for s in (1, -1):
        P = [(1.28, -1.25), (1.72, -1.75), (2.45, -1.55), (2.92, -.7), (2.95, 1.0), (2.55, 1.75), (1.28, 1.75)]
        P = P if s > 0 else [(-x, y) for x, y in P[::-1]]
        quay(t, P, TQ, lin("#d8b196"), STONED)
        for y in (-.9, .1, 1.1):   # fenders
            t.lathe("matt", [(.09, .05), (.09, .42)], 7, NIGHT, at(s * 1.24, y))
        # gate tower
        b = at(s * 1.98, .75, .5)
        t.box("matt", 1.34, 1.34, .22, STONED, b, .03)
        for k in range(5):
            w0, w1 = 1.12 - k * .045, 1.12 - (k + 1) * .045
            t.rings("matt", [flat(rect(w0, w0), .22 + k * .46), flat(rect(w1, w1), .68 + k * .46)], [TERRA if k % 2 == 0 else PLASTER] * 2, b, top=False)
        t.prism("matt", rect(1.2, 1.2), 2.52, 2.66, CREAM, b, .03, bot=True)
        for q in (-1, 1):
            t.prism(WI, rect(.2, .42, .09, 3), 0, .02, WHITE, b @ at(q * .22, -.505, 1.38, 0, 90 - 2.8), 0)
        t.box("matt", .5, .06, .8, TEAL, b @ at(0, -.56, .22), .02)
        t.rings("matt", [flat(rect(1.3, 1.3), 2.66), flat(rect(.05, .05), 3.45)], [TEAL * .8, TEAL], b, bot=True)
        t.ball(GO, (0, 0, 3.5), .11, m=b, seg=8, rings=5)
        for x, y in ((s * 1.55, -.95), (s * 2.55, -.75)):   # bollards
            t.lathe("matt", [(.11, .5), (.08, .68), (.13, .72), (.11, .78)], 8, NIGHT, at(x, y))
    # bridge between the towers
    n = 10
    X = np.linspace(-1.5, 1.5, n + 1)
    lo = [2.52 + .32 * (1 - (x / 1.5) ** 2) for x in X]
    V = [(x, -.2, z) for x, z in zip(X, lo)] + [(x, -.2, 3.05) for x in X] + [(x, .2, z) for x, z in zip(X, lo)] + [(x, .2, 3.05) for x in X]
    k = n + 1
    F = []
    for i in range(n):
        F += [(i, i + 1, k + i + 1, k + i), (2 * k + i + 1, 2 * k + i, 3 * k + i, 3 * k + i + 1), (k + i, k + i + 1, 3 * k + i + 1, 3 * k + i), (i + 1, i, 2 * k + i, 2 * k + i + 1)]
    t.add("matt", V, F, PLASTER, at(0, .7))
    railing(t, [(x, .52, 3.05) for x in X[::2]], .28, TEAL)
    t.tube(OR, [(x, .47, z - .02) for x, z in zip(X[1:-1], lo[1:-1])], .032, seg=5)
    # stop sign: octagon with a bar
    g = at(0, .55, 4.05)
    for x in (-.3, .3): t.tube("matt", [(x, .1, -1.0), (x, .1, -.4)], .045, NIGHT, g, 5)
    O = circ(.92, 8, .5)
    t.prism("matt", O, 0, .14, DEEP, g @ at(0, .07, 0, 0, 90), .03, bot=True)
    t.tube(RE, [(x, -.08, z) for x, z in offset(O, -.07)], .055, m=g, closed=True)
    t.box("matt", 1.12, .05, .36, NIGHT, g @ at(0, -.075, -.18), .02, bot=True)
    t.box(WI, 1.0, .05, .24, WHITE, g @ at(0, -.10, -.12), .02, bot=True)
    # barrier across the channel, hinge on the left quay; local x points to the back
    h = at(-1.5, -.55, .5)
    t.box("matt", .4, .36, .72, GOLD, h, .04)
    t.box("matt", .42, .38, .12, NIGHT, h @ at(0, 0, .42), 0)
    q = I.part("swing.barrier", h @ at(0, 0, .60, -90, 14))
    for i in range(7):
        q.box("matt", .13, .46, .16, TERRA if i % 2 == 0 else CREAM, at(0, -.35 + .46 * (i + .5), -.08), .01, bot=True)
    q.box("matt", .3, .34, .3, NIGHT, at(0, -.45, -.15), .03, bot=True)
    q.ball(RE, (0, 2.95, 0), .1, seg=8, rings=5)
    q.tube(RE, [(.085, .1, 0), (.085, 2.8, 0)], .022, seg=4)
    # freight, a buoy and plants
    for x, y, s_, c, a in ((2.55, -.15, .5, CORAL, 12), (2.62, -.62, .34, TEAL, -8), (-2.6, -.25, .46, GOLD, 8)):
        t.box("matt", s_, s_, s_, c, at(x, y, .5, a), .03)
        t.box("matt", s_ + .02, .08, s_ - .04, WOODD, at(x, y, .5, a), 0)
    agave(t, at(-2.5, -.95, .5), .4)
    return I


def armchair(t, m, col):
    t.box("matt", .92, .82, .3, col, m @ at(0, 0, .12), .07, .14, bot=True)
    t.box("matt", .6, .62, .14, col * 1.25, m @ at(0, -.08, .42), .05, .1)
    t.prism("matt", rect(.92, .95, .3, 2), 0, .24, col, m @ at(0, .45, .68, 0, 83), .06, bot=True)
    for x in (-.40, .40): t.box("matt", .2, .78, .36, col * .85, m @ at(x, -.02, .30), .06, .08)
    for x in (-.34, .34):
        for y in (-.3, .3): t.lathe("gold", [(.03, 0), (.045, .13)], 5, GOLD, m @ at(x, y))


def mic(t, m, h=1.25):
    t.lathe("matt", [(.17, 0), (.17, .03), (.02, .06), (.02, h)], 8, NIGHT, m)
    t.tube("matt", [(0, 0, h - .02), (0, -.12, h + .1)], .03, STEEL, m, 6)
    t.ball("gloss", (0, -.17, h + .17), .095, STEEL, m, 8, 6)


def s3():
    """Yes, she is: round talk-show stage, two armchairs, a question and an answer bubble."""
    I = Isle("s3"); t = I.t
    land(t, np.array(circ(2.85, 18)), GO, lin("#dcae88"), lin("#a87468"), ROCK, 13, j=.02)
    t.prism("matt", circ(2.30, 16), .5, .64, TERRAD, ch=.02, top=WOODD * 1.3)
    t.tube(OR, [(x, y, .60) for x, y in circ(2.32, 16)], .028, seg=5, closed=True)
    t.prism("matt", circ(1.95, 16), .64, .78, TEAL, ch=.02, top=PETROL * 1.2)
    t.prism("matt", circ(1.15, 14), .78, .79, TERRA, at(0, -.05), 0, top=CORAL)
    t.prism("matt", circ(.95, 14), .79, .797, TERRA, at(0, -.05), 0, top=TERRA)
    # pleated curtain, higher in the middle
    n = 24
    R, Z = [], []
    for i in range(n + 1):
        a = D(8 + 164 * i / n)
        r = 2.02 + (.055 if i % 2 else -.055)
        R.append((r * math.cos(a), r * math.sin(a))); Z.append(2.05 + 1.15 * math.sin(a) ** 3)
    for i in range(n):
        p, q = R[i], R[i + 1]
        c = np.array([TERRA, TERRA, CORAL, CORAL]) if i % 2 else np.array([TERRAD, TERRAD, TERRA, TERRA])
        V = [(*q, .7), (*p, .7), (*p, Z[i]), (*q, Z[i + 1])]
        t.add("leaf", V, [(0, 1, 2, 3)], c)
    rim = [(2.02 * math.cos(D(8 + 164 * i / 11)), 2.02 * math.sin(D(8 + 164 * i / 11)), 2.07 + 1.15 * math.sin(D(8 + 164 * i / 11)) ** 3) for i in range(12)]
    t.tube("gold", rim, .07, GOLD, seg=6)
    t.tube(OR, [(x * .95, y * .95, z) for x, y, z in rim], .034, seg=5)
    for s in (1, -1):
        t.lathe("matt", [(.17, .6), (.17, .72), (.09, .78), (.09, 2.1), (.16, 2.18), (.16, 2.26)], 9, CREAM, at(s * 2.02, .27))
        t.ball(GO, (s * 2.02, .27, 2.42), .17, seg=9, rings=6)
        armchair(t, at(s * .92, .12, .78, s * -24), TEAL if s < 0 else GOLD * .9)
        mic(t, at(s * .50, -.62, .79, s * 40), 1.0)
        for k in (0, 1):   # spotlights at the front edge
            m = at(s * (1.25 + .55 * k), -1.55 + .65 * k, .64, s * (25 + 25 * k))
            t.lathe("matt", [(.10, 0), (.14, .2)], 8, NIGHT, m @ at(0, 0, .08, 0, -40))
            t.prism(WI, circ(.115, 6), .2, .215, WHITE, m @ at(0, 0, .08, 0, -40), 0)
    t.lathe("matt", [(.18, 0), (.05, .05), (.05, .42), (.32, .46), (.32, .51)], 12, CREAM, at(0, .25, .79))
    for x, c in ((-.13, OR), (.13, TQ)):
        t.lathe("matt", [(.05, 0), (.06, .12)], 7, CORAL if x < 0 else MINT, at(x, .22, 1.30))
    # speech bubbles above the seats
    for name, x, s, mat, ch in (("bob.question", -1.12, 1, OR, "?"), ("bob.answer", 1.12, -1, TQ, "v")):
        b = I.part(name, at(x, .35, 3.72 if x < 0 else 3.95, 0))
        bubble(b, Matrix(), 1.75, 1.25, mat, tail=.42, side=s)
        sign(b, WI if ch == "v" else GO, ch, at(0, -.12, -.42, s=.85), .075)
    agave(t, at(-2.5, -.55, .48), .42)
    palm(t, at(2.35, 1.15, .45, 20), 2.6, .35, 7, 5, 1.05, 6)
    return I


def s4():
    """Open! / Don't open!: boathouse with a tilting gate, slipway and signal mast."""
    I = Isle("s4"); t = I.t
    P = [(-2.55, -.75), (1.55, -.75), (1.55, -2.05), (2.85, -2.05), (2.85, 1.0), (2.05, 1.0), (2.05, 2.45), (-2.55, 2.45)]
    planks(t, 4.6, 3.2, at(-.25, .85, .44), 18, WOOD)
    planks(t, 1.3, 3.05, at(2.2, -.525, .44), 6, BLOND * .85)
    t.box("matt", 4.62, .1, .18, WOODD, at(-.25, -.72, .27), 0, bot=True)
    t.box("matt", .1, 3.05, .18, WOODD, at(1.62, -.53, .27), 0, bot=True); t.box("matt", 1.3, .1, .18, WOODD, at(2.2, -2.0, .27), 0, bot=True)
    t.box("matt", 4.5, 3.1, .06, NIGHT, at(-.25, .85, .37), 0, bot=True); t.box("matt", 1.2, 2.95, .06, NIGHT, at(2.2, -.525, .37), 0, bot=True)
    piles(t, [(-2.45, -.65), (-1.35, -.65), (1.05, -.65), (-2.45, 2.3), (-2.45, .8), (1.9, 2.3), (1.66, -1.95), (2.74, -1.95), (2.74, -.6), (2.74, .85)], .62)
    t.tube(TQ, flat(offset(P, .12), .035), .032, seg=5, closed=True)
    # steep A-frame house
    y0, y1, H, hw = -.05, 2.15, 4.05, 1.92
    b = at(-.55, 0, .5)
    n = 8
    for s in (1, -1):
        e = lambda u, k=0: (s * (hw + .22) * (1 - u) + s * k * .10, .0 + (H - .5) * u + k * .055 - .08)
        for i in range(n):   # roof boards
            (xa, za), (xb, zb) = e(i / n), e((i + 1) / n + .012)
            (xc, zc), (xd, zd) = e(i / n, 1), e((i + 1) / n + .012, .55)
            c = TERRA if i % 2 else TERRAD * 1.25
            ya, yb = y0 - .32, y1 + .15
            V = [(xa, ya, za), (xb, ya, zb), (xd, ya, zd), (xc, ya, zc), (xa, yb, za), (xb, yb, zb), (xd, yb, zd), (xc, yb, zc)]
            F = [(0, 3, 2, 1), (4, 5, 6, 7), (3, 7, 6, 2), (0, 4, 7, 3), (0, 1, 5, 4)]
            t.add("matt", V, F if s > 0 else [f[::-1] for f in F], c, b)
        if s > 0: t.tube("matt", [(0, y0 - .34, H - .42), (0, y1 + .18, H - .42)], .13, TERRAD, b, 6)   # ridge cap
        t.tube(OR, [(s * (hw + .20), y0 - .36, .02), (0, y0 - .36, H - .5)], .038, m=b, seg=5)
    f = lambda z: hw * (1 - z / (H - .5))
    D0, DW = 1.75, 1.0   # gate height, half width
    side = (H - .5) * (1 - DW / hw)   # wall height beside the gate
    for yy, flip in ((y0, False), (y1, True)):   # gable walls
        polys = [[(-hw, 0), (hw, 0), (0, H - .5)]] if flip else [[(-hw, 0), (-DW, 0), (-DW, side)], [(DW, 0), (hw, 0), (DW, side)], [(-f(D0), D0), (f(D0), D0), (0, H - .5)]]
        for q in polys:
            t.add("matt", [(x, yy, z) for x, z in q], [tuple(range(len(q)))[::-1 if flip else 1]], PLASTER if not flip else BLOND, b)
    t.add("matt", [(-1.6, y1 - .02, 0), (1.6, y1 - .02, 0), (0, y1 - .02, 3.0)], [(0, 1, 2)], WOODD, b)   # inside back wall
    t.box(WI, .9, .04, .42, WHITE, b @ at(0, y1 - .05, 1.05), 0)
    for s in (1, -1): t.box("matt", .1, .14, D0, WOODD, b @ at(s * DW, y0 - .02), 0)
    t.box("matt", 2.2, .16, .12, WOODD, b @ at(0, y0 - .02, D0), 0, bot=True)
    t.prism("matt", circ(.36, 14), 0, .05, TEAL, b @ at(0, y0, 2.42, 0, 90), 0)   # round window
    t.prism(WI, circ(.27, 14), 0, .065, WHITE, b @ at(0, y0, 2.42, 0, 90), 0)
    # gate, hinged at its upper edge
    g = I.part("swing.gate", b @ at(0, y0 - .10, D0, 0, -80))
    for i in range(6): g.box("matt", .325, .07, D0 - .05, TEAL * (1 if i % 2 else .8), at(-.825 + i * .33, 0, -D0 + .02), .01, bot=True)
    g.tube(TQ, [(-.88, -.06, -.12), (.88, -.06, -.12), (.88, -.06, -D0 + .14), (-.88, -.06, -D0 + .14)], .036, seg=5, closed=True)
    for z in (-.35, -1.35): g.box("matt", 1.7, .05, .11, CREAM, at(0, -.045, z), 0, bot=True)
    for z in (-.35, -1.35): g.box("matt", 1.7, .05, .11, CREAM, at(0, .045, z), 0, bot=True)
    # slipway with a boat
    s0, s1_ = (-.05, .52), (-3.0, -.22)
    for i in range(11):
        u = i / 10
        t.box("matt", 1.7, .2, .07, BLOND * (1 if i % 2 else .8), at(-.55, s0[0] + (s1_[0] - s0[0]) * u, s0[1] + (s1_[1] - s0[1]) * u - .03, 0, 14), 0, bot=True)
    for x in (-1.05, -.05): t.tube("gloss", [(x, .9, .60), (x, -.05, .60), (x, -2.95, -.14)], .035, STEEL, None, 5)
    hull(t, at(-.55, -1.35, .20, 0, 13), 2.4, .54, CREAM, CORAL)
    piles(t, [(-1.3, -1.6), (.2, -1.6)], .12)
    t.box(WI, 1.5, .04, .08, WHITE, at(-.55, .1, .58), 0)
    # signal mast on the pier
    m = at(2.25, -.9, .5)
    t.lathe("matt", [(.3, 0), (.3, .12), (.12, .2)], 8, STONED, m)
    t.tube("matt", [(0, 0, .1), (0, 0, 4.9)], .055, CREAM, m, 7)
    t.tube("matt", [(-.75, 0, 3.7), (.75, 0, 3.7)], .035, CREAM, m, 6)
    t.ball(RE, (0, 0, 4.98), .12, m=m, seg=8, rings=6)
    for x in (-.75, .75): t.tube("matt", [(x, 0, 3.7), (0, 0, 4.7)], .012, NIGHT, m, 3); t.tube("matt", [(x, 0, 3.7), (x * .35, 0, .9)], .018, CREAM, m, 4)
    for k, (c1, c2) in enumerate(((GOLD, TERRA), (CREAM, PETROL), (TEAL, CREAM), (CORAL, GOLD))):   # signal flags
        s = -1 if k < 2 else 1
        z = 3.6 - (k % 2) * .74
        x = s * (.75 - .49 * (3.7 - z) / 2.8)
        V = [(x, 0, z), (x + s * .72, .05, z), (x + s * .72, .05, z - .58), (x - s * .10, 0, z - .58)]
        t.add("leaf", V, [(0, 1, 2, 3)], c1, m)
        V = [(x + s * a, yy, z - q) for a, yy, q in ((.18, -.012, .15), (.52, .02, .15), (.52, .02, .43), (.16, -.012, .43))]
        t.add("leaf", V, [(0, 1, 2, 3)], c2, m)
        V = [(p[0], p[1] + .05, p[2]) for p in V]
        t.add("leaf", V, [(0, 1, 2, 3)], c2, m)
    lantern(t, at(2.62, -1.8, .5), 1.0)
    for x, y in ((1.75, .35), (1.85, .75)): t.lathe("matt", [(.16, 0), (.19, .2), (.16, .42), (.0, .42)], 8, CORAL if y > .5 else GOLD, at(x, y, .5))
    railing(t, [(-2.45, .1, .5), (-2.45, .9, .5), (-2.45, 1.7, .5)], .45, CREAM)
    return I


def slats(t, P, z, y, mat="matt", col=DEEP, d=.05, m=None):
    """Thin plate from an outline in (x, z), its front at depth y."""
    t.prism(mat, P, 0, d, col, (m or Matrix()) @ at(0, y + d, z, 0, 90), 0)


def pane(t, mat, w, h, m, col=WHITE):
    """Single lit rectangle in the x-z plane facing the front, standing on z = 0."""
    t.add(mat, [(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h)], [(0, 1, 2, 3)], col, m)


def frame(t, mat, w, h, m, r=.035, y=-.04, cut=.0):
    """Neon outline of a rectangle, standing on z = 0."""
    t.tube(mat, [(x, y, z + h / 2) for x, z in (rect(w, h, cut, 1) if cut else rect(w, h))], r, m=m, closed=True)


def number(t, mat, text, m, r=.07, gap=.80):
    for i, ch in enumerate(text):
        sign(t, mat, ch, m @ at((i - (len(text) - 1) / 2) * gap), r)


def blob(cx, cy, rx, ry, n=14, seed=1, amp=.07):
    rnd = random.Random(seed)
    return np.array([(cx + rx * math.cos(TAU * i / n) * (1 + rnd.uniform(-amp, amp)), cy + ry * math.sin(TAU * i / n) * (1 + rnd.uniform(-amp, amp))) for i in range(n)])


def s5():
    """can / can't: swimming, helping, catching fish. A huge lifebuoy and a seal that reaches for its fish."""
    I = Isle("s5"); t = I.t
    land(t, blob(1.0, .55, 2.15, 1.9, 16, 5), TQ, SAND, lin("#b98a80"), ROCK, 5)
    land(t, blob(-2.05, -.15, 1.05, 1.0, 11, 8), TQ, lin("#a5818c"), STONED, ROCK, 8, h=.75)
    # lifebuoy
    b = at(1.05, .55, 2.52)
    for k in range(8):
        a = [22.5 + 45 * k + d for d in (0, 22.5, 45)]
        t.tube("gloss", [(1.42 * math.cos(D(q)), 0, 1.42 * math.sin(D(q))) for q in a], .40, CREAM if k % 2 else ORANGE * .9, b, 6)
    for r, mat in ((1.86, OR), (.98, TQ)):
        t.tube(mat, [(r * math.cos(D(q)), -.14, r * math.sin(D(q))) for q in range(0, 360, 20)], .045, m=b, closed=True)
    t.box("matt", 2.3, 1.0, .34, STONED, at(1.05, .55, .45), .04)
    for s in (1, -1): t.box("matt", .3, .8, .7, WOODD, at(1.05 + s * .95, .55, .75, 0, 0, s * -20), .03)
    # pool ladder and life line
    for x in (2.55, 2.95): t.tube("matt", [(x, -.55, -.1), (x, -.55, 1.1), (x, -.15, 1.1), (x, -.1, .5)], .045, CREAM)
    for z in (.1, .4, .7): t.tube("matt", [(2.55, -.55, z), (2.95, -.55, z)], .035, CREAM)
    # seal
    q = at(-2.05, -.1, .72)
    P = spline([(-.95, 0, .10), (-.55, 0, .16), (-.05, 0, .30), (.18, 0, .75), (.22, 0, 1.18), (.42, 0, 1.52)], 2)
    t.tube("gloss", P, [.05, .12, .19, .26, .32, .33, .30, .26, .22, .21, .13], SLATEL * .75, q, 7)
    t.ball("gloss", (.52, 0, 1.60), (.17, .13, .11), SLATEL * 1.1, q, 7, 5)
    t.ball("gloss", (.68, 0, 1.64), .05, NIGHT, q, 5, 4)
    t.ball("gloss", (.40, -.18, 1.66), .045, NIGHT, q, 5, 4)
    for s in (1, -1):
        t.add("leaf", [(-.05, s * .24, .45), (.22, s * .22, .40), (.38, s * .62, .02), (.05, s * .66, .02)], [(0, 1, 2, 3)], SLATE, q)
        t.add("leaf", [(-.88, 0, .14), (-1.30, s * .30, .30), (-1.12, s * .05, .10)], [(0, 1, 2)], SLATE, q)
    # the fish
    f = I.part("bob.fish", at(-1.42, -.15, 3.0, 0, 0, -28))
    F = [(-.42, 0), (-.2, -.19), (.12, -.22), (.42, 0), (.12, .22), (-.2, .19)]
    slats(f, F, 0, -.06, "matt", DEEP, .12)
    f.tube(GO, [(x, -.09, z) for x, z in F], .045, closed=True)
    f.tube(GO, [(-.42, -.09, 0), (-.72, -.09, .22), (-.72, -.09, -.22)], .045, closed=True)
    f.ball(GO, (.2, -.09, .05), .05)
    palm(t, at(2.55, 1.35, .45, 20), 3.0, .5, 7, 4, 1.2)
    agave(t, at(-.55, .75, .48), .42); bush(t, at(2.35, .1, .45), .28)
    return I


def s6():
    """There is / There are: open lunchbox with one apple, three pencils, books and a map."""
    I = Isle("s6"); t = I.t
    P = rect(6.0, 3.9)
    planks(t, 5.9, 3.7, at(0, .15, .44), 12, WOOD)
    t.box("matt", 5.92, .1, .2, WOODD, at(0, -1.68, .25), 0, bot=True)
    piles(t, [(x, y) for x in (-2.75, -.95, .95, 2.75) for y in (-1.55, 1.85)], .7)
    t.tube(OR, [(x, y + .15, .035) for x, y in P], .032, closed=True)
    b = at(0, .3, .5)
    W_, H = 4.7, 1.3
    O, N = rect(W_, 2.1, .38, 3), rect(W_ - .3, 1.8, .28, 3)
    t.rings("gloss", [flat(O, 0), flat(O, H), flat(N, H), flat(N, .75)], [TEAL * .8, TEAL, MINT, PETROL], b, top=False)
    t.add("matt", flat(N, .75), [tuple(range(len(N)))], PETROL, b)
    t.tube(TQ, [(x, y, .98) for x, y in offset(O, .03)], .035, m=b, closed=True)
    for x in (-1.3, 1.3): t.box("gold", .42, .14, .5, GOLD, b @ at(x, -1.08, .98), .03, bot=True)
    # lid, open to the back
    l = b @ at(0, 1.02, H - .02, 0, -12)
    t.prism("gloss", rect(W_, 2.35, .38, 3), 0, .2, TEAL * .85, l @ at(0, .2, 1.2, 0, 90), .04, top=PETROL * .8, bot=True)
    t.tube(OR, [(x, -.03, z + 1.2) for x, z in rect(W_ - .35, 2.0, .3, 2)], .045, m=l, closed=True)
    t.tube("matt", [(-.6, .1, 2.3), (-.5, .1, 2.68), (.5, .1, 2.68), (.6, .1, 2.3)], .08, CREAM, l)
    sign(t, GO, "1", l @ at(-1.55, -.06, 1.05, s=.85), .08); sign(t, GO, "3", l @ at(1.35, -.06, 1.05, s=.85), .08)
    # one apple
    a = b @ at(-1.4, -.05, .75)
    red = lin("#e2453c")
    t.lathe("gloss", [(.30, 0), (.62, .25), (.74, .62), (.62, .98), (.32, 1.10), (.05, .98)], 10, red, a)
    t.tube("matt", [(0, 0, .96), (.05, 0, 1.22), (.14, 0, 1.36)], .045, WOODD, a)
    t.add("leaf", [(.08, 0, 1.2), (.30, -.12, 1.40), (.60, -.02, 1.38), (.32, .1, 1.22)], [(0, 1, 2, 3)], LEAF, a)
    # three pencils
    for i, (x, h, c, r) in enumerate(((.85, 1.9, GOLD, -9), (1.35, 2.15, CORAL, 2), (1.85, 1.8, MINT, 10))):
        t.lathe("matt", [(.17, 0), (.17, h - .42), (.17, h - .42, BLOND), (.06, h - .13, BLOND), (.06, h - .13, NIGHT), (.001, h, NIGHT)], 6, c, b @ at(x, -.1, .6, 0, 0, r))
    # books and a folded map
    for i, (c, w) in enumerate(((TERRA, .95), (GOLD, .8))): t.box("matt", w, .75, .24, c, b @ at(-.12, .25, .78 + i * .25, 8 - i * 14), 0)
    for i in range(4):
        x0, x1 = -.52 + i * .22, -.30 + i * .22
        y0, y1 = (-.45, -.60) if i % 2 else (-.60, -.45)
        t.add("leaf", [(x0, y0, .8), (x1, y1, .8), (x1, y1 + .1, 1.62), (x0, y0 + .1, 1.62)], [(0, 1, 2, 3)], (CREAM, MINT)[i % 2], b)
    lantern(t, at(-2.75, -1.35, .5), 1.3); lantern(t, at(2.75, -1.35, .5), 1.3)
    return I


def acacia(t, m, h=2.2, r=1.0):
    t.tube("matt", [(0, 0, 0), (.08, 0, h * .55), (-.05, 0, h)], [.12, .08, .05], WOODD, m, 5)
    t.tube("matt", [(.08, 0, h * .5), (.45, 0, h * .92)], .05, WOODD, m, 4)
    t.lathe("matt", [(r * .45, h - .08), (r, h + .06), (r * .72, h + .28), (.001, h + .38)], 8, LEAF * .85, m @ at(.05))
    t.lathe("matt", [(r * .25, h - .28), (r * .5, h - .18), (.001, h)], 7, LEAFD, m @ at(.62, 0, 0))


def s7():
    """a or an: a giraffe with a football, an elephant with an apple."""
    I = Isle("s7"); t = I.t
    land(t, blob(0, .1, 2.95, 2.0, 20, 21, .05), GO, lin("#dba56a"), lin("#a5663f"), lin("#53306b"), 21)
    # giraffe, looks to the right
    g, c, d = at(-1.75, .25, .5), lin("#f0b24e"), lin("#a4552e")
    for x, y in ((-.42, -.2), (-.38, .22), (.42, -.2), (.38, .22)):
        t.tube("matt", [(x * 1.05, y, 0), (x, y, .95), (x * .85, y * .8, 1.75)], [.075, .08, .14], c, g, 5)
        t.box("matt", .2, .2, .12, d, g @ at(x * 1.05, y), 0)
    t.ball("matt", (0, 0, 1.95), (.78, .36, .42), c, g, 9, 6)
    N = [(.45, 0, 2.05), (.72, 0, 2.7), (.92, 0, 3.6), (1.0, 0, 4.35)]
    t.tube("matt", N, [.32, .22, .16, .14], c, g, 7)
    t.tube("matt", [(p[0] - .16, 0, p[2] + .05) for p in N], [.12, .10, .07, .06], d, g, 4)
    t.tube("matt", [(.88, 0, 4.42), (1.18, 0, 4.36), (1.55, 0, 4.18)], [.17, .19, .10], c, g, 6)
    for s in (1, -1):
        t.tube("matt", [(.92, s * .09, 4.5), (.88, s * .11, 4.82)], .035, d, g, 4)
        t.ball("matt", (.88, s * .11, 4.85), .06, d, g, 5, 4)
        t.add("leaf", [(.86, s * .12, 4.5), (.62, s * .34, 4.62), (.78, s * .16, 4.36)], [(0, 1, 2)], c, g)
    t.ball("gloss", (1.2, -.17, 4.47), .045, NIGHT, g, 5, 4)
    for x, z, r, y in ((-.5, 1.98, .15, -.32), (-.18, 2.12, .17, -.37), (-.2, 1.78, .14, -.37), (.16, 1.92, .17, -.39), (.45, 2.12, .15, -.33), (.63, 2.55, .12, -.25), (.78, 2.95, .10, -.215), (.86, 3.35, .09, -.19), (.94, 3.75, .08, -.17)):
        t.add("matt", [(x + u, y, z + v) for u, v in circ(r, 5, x)], [(0, 1, 2, 3, 4)], d, g)
    t.tube("matt", [(-.75, 0, 2.0), (-.95, 0, 1.6), (-.95, 0, 1.25)], [.05, .035, .06], d, g, 4)
    # elephant, looks to the left
    e, c, k = at(1.62, .35, .5), lin("#8f93c9"), lin("#6a6cae")
    for x, y in ((-.45, -.3), (-.42, .32), (.55, -.3), (.52, .32)):
        t.lathe("matt", [(.21, 0), (.19, .5), (.25, 1.0)], 7, k, e @ at(x, y))
    t.ball("matt", (.08, 0, 1.35), (.98, .62, .72), c, e, 9, 7)
    t.ball("matt", (-.92, 0, 1.72), (.48, .42, .50), c, e, 8, 6)
    T = spline([(-1.25, 0, 1.62), (-1.62, 0, 1.25), (-1.98, 0, 1.45), (-1.95, 0, 2.05), (-1.72, 0, 2.45)], 2)
    t.tube("matt", T, [.21, .19, .17, .15, .14, .13, .11, .10, .10], c, e, 6)
    for s in (1, -1):
        E = [(-.62, 2.05), (-.30, 2.22), (.12, 2.02), (.16, 1.50), (-.12, 1.10), (-.46, 1.30), (-.62, 1.62)]
        t.add("leaf", [(x, s * (.42 + .22 * (x + .62)), z) for x, z in E], [tuple(range(7))], np.array([k, k * 1.1, k * 1.1, k, k * .9, k * .9, k]), e)
        t.tube("matt", [(-1.18, s * .2, 1.42), (-1.45, s * .24, 1.18), (-1.68, s * .22, 1.28)], [.06, .045, .015], CREAM, e, 5)
    t.ball("gloss", (-1.18, -.33, 1.86), .05, NIGHT, e, 5, 4)
    # apple held up by the trunk; football
    a = e @ at(-1.62, 0, 2.52, s=.42)
    t.lathe("gloss", [(.30, 0), (.62, .25), (.74, .62), (.62, .98), (.32, 1.10), (.05, .98)], 8, lin("#e2453c"), a)
    t.add("leaf", [(0, 0, 1.0), (.25, -.1, 1.4), (.65, 0, 1.45), (.35, .1, 1.1)], [(0, 1, 2, 3)], LEAF, a)
    t.tube(OR, [(x, -.36, z + .56) for x, z in circ(1.12, 12)], .10, m=a, closed=True)
    f = at(-.18, -.95, .5)
    t.ball("matt", (0, 0, .36), .36, CREAM, f, 9, 7)
    for x, z in ((0, .38), (-.24, .56), (.24, .56), (-.2, .16), (.2, .16)):
        y = -math.sqrt(max(.001, .375 ** 2 - x * x - (z - .36) ** 2))
        t.add("matt", [(x + u, y + abs(u) * abs(x) * 1.2 - .01, z + v) for u, v in circ(.085, 5, .25)], [(0, 1, 2, 3, 4)], NIGHT, f)
    t.tube(TQ, [(x, y, .02) for x, y in circ(.55, 14)], .035, m=f, closed=True)
    acacia(t, at(1.75, 1.45, .45), 3.1, 1.15)
    agave(t, at(2.55, -.55, .45), .42); agave(t, at(-2.5, -.35, .45), .38)
    return I


def s8():
    """Time and date: clock tower at half past two with a pendulum, and a calendar."""
    I = Isle("s8"); t = I.t
    quay(t, [(-2.3, -1.7), (2.3, -1.7), (3.0, -1.0), (3.0, .9), (1.2, 2.3), (-1.2, 2.3), (-3.0, .9), (-3.0, -1.0)], OR, lin("#d8b196"), STONED)
    b = at(-.85, .55, .5, s=.92)
    t.box("matt", 2.35, 2.1, .3, STONED, b, .04)
    t.rings("matt", [flat(rect(1.75, 1.6), .3), flat(rect(1.55, 1.45), 2.5)], [TERRA, PLASTER], b, top=False)
    for z in (.95, 1.65): t.box("matt", 1.82, 1.66, .12, TERRAD, b @ at(0, 0, z), 0)
    t.box("matt", 1.95, 1.8, .16, TERRAD, b @ at(0, 0, 2.42), 0, bot=True)
    t.box("matt", 1.85, 1.7, 1.85, PLASTER, b @ at(0, 0, 2.58), 0)
    t.box("matt", 2.15, 2.0, .16, TERRAD, b @ at(0, 0, 4.40), 0, bot=True)
    t.rings("matt", [flat(rect(2.15, 2.0), 4.56), flat(rect(.7, .65), 5.15), flat(rect(.04, .04), 5.75)], [TEAL * .8, TEAL, MINT], b)
    t.ball(GO, (0, 0, 5.82), .11, m=b)
    # face with twelve marks; the hour hand stands between 2 and 3
    f = b @ at(0, -.87, 3.5)
    slats(t, circ(.84, 18), 0, -.03, "matt", CREAM, .05, f)
    t.tube(OR, [(x, -.07, z) for x, z in circ(.86, 18)], .06, m=f, closed=True)
    for i in range(12):
        t.box("matt", .07 if i % 3 else .10, .03, .13 if i % 3 else .2, DEEP, f @ at(0, -.04, 0, 0, 0, 30 * i) @ at(0, 0, .55), 0, bot=True)
    for a, l, w in ((75, .42, .11), (180, .66, .075)):
        t.box("matt", w, .04, l + .1, NIGHT, f @ at(0, -.08, 0, 0, 0, a) @ at(0, 0, -.1), 0, bot=True)
    t.ball("gold", (0, -.10, 0), .08, GOLD, f)
    # pendulum in a lit niche
    pane(t, WI, .62, 1.62, b @ at(0, -.835, .62, 0, 2.6))
    p = I.part("swing.pendulum", b @ at(0, -.93, 2.2, 90))   # local x points to the back, so it swings sideways
    p.box("matt", .06, .06, 1.15, NIGHT, at(0, 0, -1.15), 0, bot=True)
    p.lathe("gold", [(.001, -.05), (.21, -.02), (.21, .04), (.001, .07)], 10, GOLD, at(0, 0, -1.18, 0, 0, 90))
    # calendar: weeks in rows, one lit day
    c = at(1.65, .35, .5)
    for x in (-.85, .85): t.box("matt", .14, .14, 2.6, WOODD, c @ at(x, .12), 0)
    t.box("matt", 2.05, .16, 2.0, CREAM, c @ at(0, 0, .72), .03, bot=True)
    t.box("matt", 2.05, .2, .42, TERRA, c @ at(0, -.02, 2.4), 0, bot=True)
    for x in (-.55, 0, .55): t.tube("gold", [(x, -.14, 2.62), (x, -.14, 2.95), (x, .1, 2.95)], .045, GOLD, c)
    for i in range(15):
        x, z = -.76 + (i % 5) * .38, 1.88 - (i // 5) * .47
        if i == 8: pane(t, OR, .30, .36, c @ at(x, -.10, z))
        else: pane(t, "matt", .28, .34, c @ at(x, -.09, z), (MINT, SAND)[i % 2] * .8)
    frame(t, TQ, 2.16, 2.22, c @ at(0, -.05, .66), .035)
    lantern(t, at(-2.55, -.95, .5), 1.4)
    palm(t, at(2.45, 1.0, .5, 20), 3.6, .3, 7, 31, 1.15)
    return I


SIGNS.update({
    "A": [[(0, 0), (.31, 1), (.62, 0)], [(.12, .36), (.50, .36)]],
    "B": [[(.05, 0), (.05, 1), (.38, .98), (.50, .76), (.36, .54), (.05, .52)], [(.36, .54), (.58, .30), (.40, .02), (.05, 0)]],
    "C": [[(.58, .84), (.36, 1), (.12, .86), (.03, .5), (.12, .14), (.36, 0), (.58, .16)]],
    "D": [[(.05, 0), (.05, 1), (.36, .94), (.58, .5), (.36, .06), (.05, 0)]], "E": [[(.56, 1), (.05, 1), (.05, 0), (.56, 0)], [(.05, .52), (.46, .52)]],
    "S": [[(.56, .86), (.32, 1), (.08, .82), (.16, .58), (.46, .44), (.56, .2), (.32, 0), (.04, .14)]], "T": [[(.02, 1), (.60, 1)], [(.31, 1), (.31, 0)]],
    "W": [[(0, 1), (.15, 0), (.31, .7), (.47, 0), (.62, 1)]], "R": [[(.05, 0), (.05, 1), (.40, .97), (.52, .74), (.38, .5), (.05, .5)], [(.30, .5), (.58, 0)]], "O": [_oval(.31, .5, .30, .5, 10)],
})


def s9():
    """Vocabulary: a typewriter whose keyboard is a flight of terraces."""
    I = Isle("s9"); t = I.t
    quay(t, [(-2.6, -2.15), (2.6, -2.15), (3.05, -1.7), (2.75, 1.9), (2.3, 2.3), (-2.3, 2.3), (-2.75, 1.9), (-3.05, -1.7)], TQ, lin("#d8b196"), STONED)
    b = at(0, 0, .5)
    red = lin("#d2553c")
    # side cheeks and body
    side = [(-1.75, 0), (1.75, 0), (1.75, 1.75), (.55, 1.9), (.30, 1.35), (-1.75, .38)]
    for s in (1, -1):
        V = [(s * 2.42, y, z) for y, z in side] + [(s * 2.08, y, z) for y, z in side]
        n = len(side)
        F = [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
        t.add("gloss", V, F if s > 0 else [f[::-1] for f in F], red, b)
    t.box("gloss", 4.2, 1.35, 1.62, red * .85, b @ at(0, 1.08), .05)
    # terraces with keys
    for r in range(3):
        y, z = -1.42 + r * .62, .22 + r * .32
        t.box("matt", 4.16, .62, z, DEEP, b @ at(0, y), 0, top=VIOLET)
        n = 6
        for i in range(n):
            k = b @ at((i - (n - 1) / 2) * .66 + (.12, 0, -.12)[r], y - .02, z, 0, 12)
            t.lathe("matt", [(.17, 0), (.27, .13), (.24, .20)], 8, CREAM if (i + r) % 4 else GOLD, k)
            ch = {(2, 1): "A", (2, 2): "B", (2, 3): "C", (1, 1): "D", (1, 3): "E", (1, 4): "R", (0, 2): "S", (0, 3): "T"}.get((r, i))
            if ch: glyph_flat(t, ch, k)
    # roller and paper
    t.tube("matt", [(-2.25, .95, 2.15), (2.25, .95, 2.15)], .30, NIGHT, b, 8)
    for s in (1, -1): t.tube("gold", [(s * 2.25, .95, 2.15), (s * 2.55, .95, 2.15)], .20, GOLD, b, 7)
    t.tube("gold", [(-2.4, .9, 2.2), (-2.75, .55, 2.65)], .05, GOLD, b, 4)
    y = lambda z: 1.05 + .10 * (z - 2.2) ** 2
    Z = [2.2, 3.0, 3.7, 4.3]
    for z0, z1 in zip(Z, Z[1:]):
        t.add("leaf", [(-1.5, y(z0), z0), (1.5, y(z0), z0), (1.5, y(z1), z1), (-1.5, y(z1), z1)], [(0, 1, 2, 3)], PLASTER, b)
    for i, ch in enumerate("ABC"): sign(t, OR, ch, b @ at(-.85 + i * .85, y(3.4) - .10, 3.05, 0, -14, 0, .88), .09)
    t.tube(TQ, [(-1.2, y(2.72) - .05, 2.72), (.7, y(2.72) - .05, 2.72)], .04, m=b)
    t.tube(TQ, [(-2.05, .36, 1.70), (2.05, .36, 1.70)], .045, m=b)
    for s in (1, -1): t.tube(OR, [(s * 2.45, y_, z_) for y_, z_ in side[2:]], .035, m=b)
    palm(t, at(-2.2, 2.0, .5, 150), 3.3, .3, 7, 3, 1.1)
    return I


def glyph_flat(t, ch, k):
    """Letter painted on a key: flat strokes on its top."""
    s, z = .34, .206
    for q in SIGNS[ch]:
        for (x0, y0), (x1, y1) in zip(q, q[1:]):
            a, b = np.array([(x0 - .31) * s, (y0 - .5) * s]), np.array([(x1 - .31) * s, (y1 - .5) * s])
            d = (b - a) / max(1e-6, np.linalg.norm(b - a)) * .018
            n = np.array([-d[1], d[0]])
            t.add("matt", [(*(p), z) for p in (a - d - n, b + d - n, b + d + n, a - d + n)], [(0, 1, 2, 3)], NIGHT, k)


def portrait(t, m, back, skin, hair, neon):
    """Picture in a frame: head and shoulders without a face."""
    t.box("matt", .92, .08, 1.16, CREAM, m, 0, bot=True)
    pane(t, "matt", .76, .98, m @ at(0, -.05, .09), back)
    t.add("matt", [(x, -.06, z) for x, z in ((-.30, .09), (.30, .09), (.26, .36), (.10, .46), (-.10, .46), (-.26, .36))], [tuple(range(6))], neon, m)
    t.add("matt", [(x * 1.12, -.065, .70 + z * 1.15) for x, z in circ(.19, 9)], [tuple(range(9))], hair, m)
    t.add("matt", [(x, -.07, .65 + z) for x, z in circ(.155, 9)], [tuple(range(9))], skin, m)


def s10():
    """Who is who: houseboat with a wall of pictures that are linked by light."""
    I = Isle("s10"); t = I.t
    half = [(-2.9, 1.05), (-2.6, 1.3), (1.0, 1.3), (2.2, .95), (3.25, .0)]
    O = np.array([(x, -y) for x, y in half] + [(x, y) for x, y in half[:-1][::-1]])
    O[:, 1] += .25
    ring = lambda d, z, k=0.0: np.array([(x + d * (x > 2) , .25 + (y - .25) * (1 + d * .4), z + k * max(0, x) ** 2) for x, y in O])
    t.rings("gloss", [ring(-.35, -.3), ring(-.1, .1), ring(0, .62, .035)], [TERRAD, TERRA, CORAL], top=False)
    t.rings("gloss", [ring(0, .62, .035), ring(.05, .82, .035)], [CREAM, CREAM], top=False)
    t.add("matt", ring(-.02, .74, .035), [tuple(range(len(O)))], BLOND)
    t.tube(TQ, flat(offset(O, .13), .035), .032, closed=True)
    # cabin
    b = at(-.55, .45, .76)
    t.box("matt", 4.0, 1.5, 1.05, PLASTER, b, 0)
    for i in range(4): pane(t, WI, .52, .48, b @ at(-1.45 + i * .8, -.76, .36))
    t.box("matt", .5, .04, .86, TEAL, b @ at(1.6, -.76, 0), 0)
    t.box("matt", 4.3, 1.8, .14, TEAL, b @ at(0, 0, 1.05), .03, bot=True)
    # wall of pictures on the roof
    w = b @ at(-.15, .15, 1.19)
    t.box("matt", 4.05, .14, 1.85, DEEP, w @ at(0, .1, .1), .03)
    frame(t, OR, 4.0, 1.8, w @ at(0, 0, .13), .045)
    skin = (lin("#8a5638"), lin("#f0c09a"), lin("#c88a5e"))
    for i, (bk, sk, hr, c) in enumerate(((PETROL, 1, lin("#b8542c"), TERRA), (VIOLET, 0, NIGHT, MINT), (TERRAD, 2, NIGHT, GOLD), (TEAL, 1, GOLD, CREAM))):
        portrait(t, w @ at(-1.44 + i * .96, -.02, .42 + (.12 if i % 2 else 0)), bk, skin[sk], hr, c)
    t.tube(GO, [(x, -.10, .30 + (.12 if i % 2 else 0)) for i, x in enumerate((-1.44, -.48, .48, 1.44))], .035, m=w)
    # dish on the roof, mast with pennants, rail at the bow
    d = b @ at(2.0, .1, 1.19)
    t.tube("matt", [(0, 0, 0), (0, 0, 2.6)], .07, CREAM, d, 6)
    q = d @ at(0, -.05, 2.75, -30, 58)
    t.lathe("leaf", [(.10, 0), (.45, .10), (.72, .32)], 10, CREAM, q)
    t.tube(TQ, [(x, y, .33) for x, y in circ(.72, 14)], .04, m=q, closed=True)
    t.tube("matt", [(0, 0, 0), (0, 0, .6)], .03, STEEL, q); t.ball(OR, (0, 0, .62), .08, m=q)
    railing(t, [(1.75, -.72, .88), (2.4, -.52, .98), (3.1, .2, 1.1), (2.4, 1.0, .98)], .42, CREAM)
    t.tube("matt", [(-2.7, .9, .7), (-2.7, .9, 4.3)], .05, CREAM)
    for i, c in enumerate((GOLD, CORAL, MINT)):
        z = 4.2 - i * .62
        t.add("leaf", [(-2.7, .9, z), (-2.7, .9, z - .5), (-3.35, .8, z - .25)], [(0, 1, 2)], c)
    t.lathe("matt", [(.2, 0), (.26, .28), (.2, .28)], 7, TEAL, at(1.75, .95, .85)); bush(t, at(1.75, .95, 1.05), .3)
    return I


def s11():
    """Listen carefully: headphones over a cassette, between two towers of speakers."""
    I = Isle("s11"); t = I.t
    H = circ(1, 8, .5)
    S = lambda k, sy=.78: [(x * k, y * k * sy + .1) for x, y in H]
    quay(t, S(3.15), GO, lin("#b98a9a"), STONED)
    t.prism("matt", S(2.6), .5, .72, STONED, ch=.03, top=lin("#d8b196"))
    # speaker towers
    for s in (1, -1):
        m = at(s * 2.32, .2, .72, s * -14)
        for i, (w, h, z) in enumerate(((1.05, 1.15, 0), (.9, .95, 1.17))):
            t.box("matt", w, .85, h, (TERRAD, TEAL * .8)[i], m @ at(0, 0, z), .04)
            f = m @ at(0, -.43, z + h / 2, 0, 90)
            t.lathe("matt", [(w * .42, 0), (w * .42, .05), (w * .34, .06), (w * .34, .06, NIGHT), (w * .13, -.0, NIGHT), (w * .13, .0, GOLD), (.001, .06, GOLD)], 12, CREAM, f)
            t.tube(OR if i == 0 else TQ, [(x, y, .06) for x, y in circ(w * .40, 14)], .035, m=f, closed=True)
    # headphones
    h = at(0, .45, 2.75)
    A = [(1.32 * math.cos(D(a)), 0, 1.45 * math.sin(D(a)) + .3) for a in range(0, 181, 18)]
    t.tube("gloss", A, .17, CREAM, h, 6)
    t.tube(TQ, [(x * 1.02, -.18, z * 1.0 + .02) for x, _, z in A], .045, m=h)
    for s in (1, -1):
        c = h @ at(s * 1.42, 0, -.12, 0, 0, s * 90)
        t.lathe("gloss", [(.50, -.42, NIGHT), (.62, -.32, NIGHT), (.62, -.12, NIGHT), (.62, -.12, CORAL), (.62, .12, CORAL), (.42, .24, CORAL)], 12, CORAL, c)
        t.tube(OR, [(x, y, .10) for x, y in circ(.63, 14)], .045, m=c, closed=True)
    # cassette
    k = at(0, -.05, .72)
    t.box("matt", 2.0, .3, 1.3, GOLD, k, .04)
    t.box("matt", 1.7, .04, .80, CREAM, k @ at(0, -.155, .36), 0, bot=True)
    t.box("matt", 1.7, .045, .16, TERRA, k @ at(0, -.16, .95), 0, bot=True)
    t.box("matt", 1.05, .05, .36, NIGHT, k @ at(0, -.16, .46), 0, bot=True)
    for s, n in ((1, "a"), (-1, "b")):
        g = I.part("spin.reel-" + n, k @ at(s * .32, -.20, .64, 0, -90))
        g.lathe("matt", [(.13, -.03), (.13, .02)], 6, CREAM, at(0, 0, 0, 0, 180))
        for a in (0, 60): g.box("matt", .30, .05, .02, CREAM, at(0, 0, -.045, a), 0, bot=True)
    V = [(-.62, 0), (.62, 0), (.5, .24), (-.5, .24)]
    slats(t, V, .02, -.19, "matt", TERRAD, .06, k)
    # sound
    for s in (1, -1):
        for r in (.42, .74): t.tube(GO, [(s * (2.15 + r * math.cos(D(a))) , .3, 3.35 + r * math.sin(D(a))) for a in (20, 55, 90, 125, 160)], .045)
    agave(t, at(-1.0, -1.65, .5), .36); agave(t, at(1.0, -1.65, .5), .36)
    return I


def s12():
    """Write about yourself: an open notebook with five lines and a fountain pen on a rock."""
    I = Isle("s12"); t = I.t
    P = blob(0, .25, 2.9, 1.95, 18, 41, .09)
    land(t, P, OR, lin("#c98f74"), lin("#8a5a68"), ROCK, 41, h=.5)
    R = blob(0, .75, 2.25, 1.25, 14, 44, .08)
    t.rings("matt", [flat(R, .45), flat(off(R, -.10), .95), flat(off(R, -.28), 1.15)], [lin("#5a3a6a"), lin("#a06a66"), lin("#dba98a")])
    # notebook, leaning back; pages are slightly arched
    b = at(-.1, .15, 1.12, 0, -24)
    n = 4
    for s in (1, -1):
        X = [s * 2.05 * i / n for i in range(n + 1)]
        Y = [.0, -.20, -.22, -.14, -.02]
        for i in range(n):
            q = [(X[i], Y[i], .08), (X[i + 1], Y[i + 1], .08), (X[i + 1], Y[i + 1], 2.55), (X[i], Y[i], 2.55)]
            t.add("matt", q, [(0, 1, 2, 3)[::s]], np.array([PLASTER * (.62 if i == 0 else 1), PLASTER, PLASTER, PLASTER * (.62 if i == 0 else 1)]), b)
            q = [(X[i], Y[i], 2.55), (X[i + 1], Y[i + 1], 2.55), (X[i + 1], .1, 2.55), (X[i], .1, 2.55)]
            t.add("matt", q, [(0, 1, 2, 3)[::s]], CREAM * .8, b)
    t.box("matt", 4.4, .12, 2.75, TERRA, b @ at(0, .12, -.02), .02)
    yy = lambda x: np.interp(abs(x), [0, .5125, 1.025, 1.5375, 2.05], [0, -.20, -.22, -.14, -.02]) - .035
    for i, l in enumerate((1.75, 1.6, 1.8, 1.45, 1.1)):   # five sentences
        z = 2.15 - i * .42
        t.tube(TQ, [(x, yy(x), z) for x in np.linspace(-1.9, -1.9 + l, 4)], .04, m=b)
    # portrait frame on the right page
    frame(t, OR, .8, .95, b @ at(1.15, -.2, 1.3), .045)
    t.tube(OR, [(x + 1.15, -.24, z + 1.98) for x, z in circ(.14, 8)], .04, m=b, closed=True)
    t.tube(OR, [(.90, -.24, 1.42), (.98, -.24, 1.68), (1.15, -.24, 1.76), (1.32, -.24, 1.68), (1.40, -.24, 1.42)], .04, m=b)
    for z, l in ((.95, 1.3), (.55, .8)): t.tube(GO, [(x, yy(x), z) for x in np.linspace(.5, .5 + l, 3)], .04, m=b)
    # fountain pen, its nib ends the last line
    p = b @ at(-.62, -.22, .46, 0, 14, 33)
    t.lathe("gold", [(.001, 0), (.10, .30), (.15, .52)], 6, GOLD, p)
    t.lathe("gloss", [(.17, .52, NIGHT), (.20, .85, NIGHT), (.24, .95, NIGHT), (.24, .95, TEAL), (.27, 1.6, TEAL), (.27, 2.5, TEAL), (.29, 2.5, GOLD), (.29, 2.66, GOLD), (.27, 2.66, PETROL), (.25, 4.0, PETROL), (.12, 4.18, PETROL)], 9, TEAL, p)
    t.box("gold", .07, .07, 1.0, GOLD, p @ at(0, -.31, 2.6), 0, bot=True)
    t.tube(TQ, [(x, y, 2.45) for x, y in circ(.30, 10)], .04, m=p, closed=True)
    # inkwell
    k = at(2.15, -.85, .5)
    t.lathe("gloss", [(.36, 0), (.42, .12), (.42, .42), (.2, .55), (.2, .68), (.26, .70), (.26, .78)], 8, PETROL, k)
    palm(t, at(-2.5, .95, .45, 170), 2.7, .4, 7, 6, 1.0)
    agave(t, at(-1.9, -.85, .45), .4)
    return I


def en_finale():
    """Lighthouse with a radio studio and a transmitter mast."""
    I = Isle("en-finale"); t = I.t
    P = blob(0, .2, 3.0, 2.2, 20, 51, .06)
    land(t, P, GO, lin("#dba98a"), lin("#a06a66"), ROCK, 51)
    R = blob(-.1, .9, 1.75, 1.3, 12, 55, .07)
    t.rings("matt", [flat(R, .45), flat(off(R, -.1), .85), flat(off(R, -.25), 1.02)], [lin("#5a3a6a"), lin("#a06a66"), lin("#dba98a")])
    b = at(-.1, .85, 1.0)
    r = lambda z: .82 - .085 * z
    Z = [0, .7, 1.4, 2.1, 2.8, 3.4]
    t.lathe("matt", [q for i in range(5) for q in ((r(Z[i]), Z[i], (TERRA, PLASTER)[i % 2]), (r(Z[i + 1]), Z[i + 1], (TERRA, PLASTER)[i % 2]))], 12, TERRA, b)
    for z, a in ((.95, -14), (1.75, 10), (2.45, -8)):
        pane(t, WI, .2, .36, b @ at(0, 0, 0, a) @ at(0, -r(z) - .03, z, 0, 5))
    t.lathe("matt", [(.55, 3.36), (.86, 3.5), (.86, 3.6)], 12, DEEP, b)
    t.tube("matt", [(x, y, 3.92) for x, y in circ(.82, 10)], .03, CREAM, b, closed=True)
    for x, y in circ(.82, 10): t.tube("matt", [(x, y, 3.6), (x, y, 3.92)], .025, CREAM, b)
    t.lathe(WI, [(.44, 3.6), (.44, 4.25)], 8, WHITE, b)
    for x, y in circ(.46, 8): t.box("matt", .05, .05, .66, NIGHT, b @ at(x, y, 3.6), 0)
    t.lathe("matt", [(.62, 4.22), (.55, 4.36), (.001, 4.85)], 10, TEAL, b)
    t.ball(GO, (0, 0, 4.92), .10, m=b)
    # waves of the broadcast
    for s in (1, -1):
        for k, q in enumerate((.75, 1.2, 1.65)):
            t.tube((GO, OR, TQ)[k], [(s * q * math.cos(D(a)), -.1, 3.95 + q * math.sin(D(a))) for a in (-38, -19, 0, 19, 38)], .055, m=b)
    # studio
    s = at(-1.85, -.25, .5)
    t.prism("matt", rect(1.75, 1.45, .4, 3), 0, 1.15, PLASTER, s, 0)
    t.prism("matt", rect(1.95, 1.65, .45, 3), 1.15, 1.3, TEAL, s, .03, bot=True)
    pane(t, WI, .95, .55, s @ at(0, -.735, .42)); frame(t, TQ, 1.05, .64, s @ at(0, -.73, .375), .04)
    k = s @ at(0, -.2, 1.3)   # microphone on the roof
    t.lathe("matt", [(.3, 0), (.3, .08), (.06, .14), (.06, .4)], 8, NIGHT, k)
    t.lathe("gloss", [(.2, .5), (.27, .62), (.27, 1.0), (.27, 1.0, STEEL), (.24, 1.22, STEEL), (.001, 1.36, STEEL)], 9, TERRA, k)
    t.tube(OR, [(.36 * math.cos(D(a)), -.03, .75 + .36 * math.sin(D(a))) for a in range(180, 361, 30)], .045, m=k)
    # lattice mast
    m = at(2.0, .35, .5)
    t.box("matt", 1.2, 1.0, .3, STONED, m, .03)
    H = 4.3
    c = lambda q, z: (q[0] * .42 * (1 - z / H * .85), q[1] * .42 * (1 - z / H * .85), .3 + z)
    K = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    for q in K: t.tube("matt", [c(q, 0), c(q, H)], .04, CREAM, m)
    Z = [0, 1.15, 2.2, 3.1, 3.8]
    for z0, z1 in zip(Z, Z[1:]):
        for i in range(4):
            a, b_ = K[i], K[(i + 1) % 4]
            t.tube("matt", [c(a, z0), c(b_, z1)], .025, TERRA, m); 
            if i % 2 == 0: t.tube("matt", [c(b_, z0), c(a, z1)], .025, TERRA, m)
    t.tube("matt", [(0, 0, .3 + H - .1), (0, 0, .3 + H + .5)], .03, CREAM, m); t.ball(RE, (0, 0, .3 + H + .55), .12, m=m)
    d = I.part("spin.dish", m @ at(0, -.0, 2.95))
    q = at(0, -.35, 0, 0, 70)
    d.lathe("leaf", [(.06, 0), (.30, .07), (.46, .22)], 9, CREAM, q)
    d.tube(TQ, [(x, y, .22) for x, y in circ(.46, 12)], .035, m=q, closed=True)
    palm(t, at(-2.6, .75, .45, 170), 2.8, .35, 7, 9, 1.1)
    agave(t, at(1.25, -1.15, .47), .4); bush(t, at(-.55, -1.05, .47), .26)
    return I


# ============================================================ Maths: neon arcade
def m1():
    """Terms: stepped temple, four columns, each carrying one sign of arithmetic."""
    I = Isle("m1"); t = I.t
    slab(t, rect(5.7, 4.3), TQ)
    for k, (w, d, z) in enumerate(((5.0, 3.4, .72), (4.7, 2.9, .94), (4.4, 2.4, 1.16))):
        t.prism("gloss", rect(w, d), z - .22, z, (SLATEL, MAUVE, ICE)[k], at(0, .35), .02)
    t.tube(GO, [(-2.5, -1.36, .70), (2.5, -1.36, .70)], .026, seg=5)
    for x in (-1.65, -.55, .55, 1.65):
        b = at(x, .15, 1.16)
        t.box("matt", .68, .68, .12, SLATEL, b, .02)
        n = 16   # fluted shaft
        ring = lambda r, z: [(r * (1 if i % 2 else .88) * math.cos(TAU * i / n), r * (1 if i % 2 else .88) * math.sin(TAU * i / n), z) for i in range(n)]
        t.rings("matt", [ring(.27, .12), ring(.22, 1.72)], [MAUVE, ICE], b, top=False)
        t.lathe("matt", [(.22, 1.70), (.32, 1.84)], 12, ICE, b)
        t.box("matt", .7, .7, .12, SLATEL, b @ at(0, 0, 1.84), .02, bot=True)
    # cella behind the columns
    t.box("matt", 3.7, .9, 1.84, SLATE, at(0, 1.05, 1.16), 0)
    for x in (-1.1, 0, 1.1):
        t.box(CY, .06, .03, 1.3, WHITE, at(x - .28, .585, 1.4), 0); t.box(CY, .06, .03, 1.3, WHITE, at(x + .28, .585, 1.4), 0)
    t.prism("gloss", rect(4.35, 2.1), 3.12, 3.36, INDIGO, at(0, .62), .03, bot=True)
    t.tube(TQ, [(x, y + .62, 3.24) for x, y in rect(4.40, 2.15)], .034, seg=5, closed=True)
    q = I.part("bob.signs", at(0, .1, 3.62))
    for x, ch, mat in ((-1.65, "+", GO), (-.55, "-", TQ), (.55, ".", GO), (1.65, ":", TQ)):
        t.box("matt", .5, .5, .1, SLATEL, at(x, .1, 3.36), .02)
        sign(q, mat, ch, at(x, 0, -.02, s=1.15), .105, 6, 1.75)
    for x in (-2.5, 2.5): topiary(t, at(x, -1.65, .5), "cone", 1.25)
    return I


def m2():
    """Sentence and term: a machine takes in speech bubbles and puts out number cubes."""
    I = Isle("m2"); t = I.t
    slab(t, rect(6.3, 3.0, 1.45, 4), OR)
    def belt(x0, x1, z, m=Matrix()):
        L = x1 - x0
        P = [(x + (x0 + x1) / 2, zz + z - .17) for x, zz in rect(L, .34, .169, 2)]
        t.prism("matt", P, 0, 1.05, NIGHT, at(0, .475, 0, 0, 90), 0, bot=True)
        t.prism("gloss", offset(P, -.07), 0, 1.13, SLATEL, at(0, .515, 0, 0, 90), 0, bot=True)
        for i in range(int(L / .42)):
            t.prism("gold", circ(.07, 6), 0, 1.17, GOLD, at(x0 + .26 + i * .42, .535, z - .17, 0, 90), 0)
        for x in (x0 + .3, x1 - .3):
            for y in (-.42, .34): t.box("matt", .12, .12, z - .8, SLATE, at(x, y, .5), 0)
    belt(-3.0, -.6, 1.35)
    belt(.6, 3.0, 1.35)
    # machine body
    b = at(0, .15, .5)
    t.prism("gloss", rect(1.75, 1.6, .2, 3), 0, .2, NIGHT, b, .02)
    t.prism("gloss", rect(1.65, 1.5, .2, 3), .2, 2.45, VIOLET, b, .06)
    t.prism("matt", rect(1.75, 1.6, .24, 3), 2.0, 2.16, TEAL, b, .02, bot=True)
    for s in (1, -1):   # openings
        t.box("matt", .06, 1.1, .95, NIGHT, b @ at(s * .82, -.05, .84), 0)
        t.tube(TQ if s > 0 else OR, [(s * .86, y - .05, z + 1.32) for y, z in rect(1.12, .98, .12, 2)], .035, m=b, seg=5, closed=True)
    P = circ(.95, 4, .5)   # funnel for ideas
    t.rings("gloss", [flat(rect(.55, .55), 2.45), flat(rect(.55, .55), 2.62), flat(rect(1.35, 1.25), 3.25), flat(rect(1.35, 1.25), 3.34), flat(rect(1.2, 1.1), 3.34), flat(rect(.5, .5), 2.8)], [SLATEL, SLATEL, TEAL, TEAL, INDIGO, NIGHT], b)
    t.tube(GO, [(x, y, 3.36) for x, y in rect(1.30, 1.20)], .034, m=b, seg=5, closed=True)
    for x, h in ((-.52, 3.75), (-.24, 3.4)):   # pipes at the back
        t.tube("gloss", spline([(x, .72, 1.0), (x, 1.02, 1.3), (x, 1.02, h - .5), (x, 1.02, h)], 1), .11, STEEL, b, 6)
        t.lathe("gold", [(.15, h - .12), (.17, h), (.10, h + .02)], 8, GOLD, b @ at(x, 1.02))
    # gears on the front
    g = I.part("spin.gear", b @ at(-.18, -.77, 1.38, 0, 90))
    gear(g, "gold", .60, 12, .12, GOLD, INDIGO)
    g = I.part("spin.pinion", b @ at(.50, -.77, .84, 0, 90))
    gear(g, "gloss", .33, 7, .12, TEAL, NIGHT)
    for i, mat in enumerate((RE, GO, TQ)): t.ball(mat, (.32 + i * .19, -.77, 1.86), .06, m=b, seg=7, rings=5)
    # speech bubbles in, cubes out
    for x, side in ((-2.52, 1), (-1.45, 1)):
        m = at(x, .0, 1.93 if x < -2 else 1.93)
        P = bubble_outline(.92, .74, .19, side, .2)
        t.prism("matt", P, 0, .26, CREAM, m @ at(0, .13, 0, 0, 90), .03, bot=True)
        t.tube(OR, [(u, -.14, v) for u, v in offset(P, -.035)], .026, m=m, seg=5, closed=True)
        for k, w in enumerate((.56, .56, .34)): t.box("matt", w, .02, .07, VIOLET, m @ at(-.28 + w / 2, -.135, .12 - k * .16), 0, bot=True)
    for x, ch in ((1.26, "3"), (2.01, "+"), (2.76, "4")):
        m = at(x, -.02, 1.35, 0)
        t.box("gloss", .69, .66, .69, SLATEL, m, .06, bot=True, top=MAUVE)
        sign(t, WI if ch != "+" else GO, ch, m @ at(0, -.34, .10, s=.49), .10, 5)
    crystal(t, at(-1.9, -1.05, .5), .55, MAUVE)
    for s in (1, -1): topiary(t, at(s * 1.75, 1.02, .5), "cone", 2.1)
    return I


def m3():
    """Calculation tree: (3 + 4) . (9 - 2) = 49, leaves at the top, result at the root."""
    I = Isle("m3"); t = I.t
    slab(t, circ(2.55, 10, .5), GO, SLATE, INDIGO)
    t.prism("gloss", circ(1.85, 10, .5), .5, .76, SLATEL, ch=.03, top=SLATE)
    t.prism("gloss", circ(1.2, 10, .5), .76, 1.02, MAUVE, ch=.03, top=SLATEL)
    def node(x, z, r, ch, ring, col=DEEP):
        m = at(x, 0, z)
        k = 1.04 if ch.isdigit() else 1.5
        t.prism("gloss", circ(r, 12), 0, .26, col, m @ at(0, .13, 0, 0, 90), .05, bot=True)
        t.tube(ring, [(u, -.145, v) for u, v in circ(r - .035, 12)], .042, m=m, seg=5, closed=True)
        sign(t, WI, ch, m @ at(0, -.15, -r * k / 2, s=r * k), .10, 5, 1.7)
    # trunk and branches; every fork joins two numbers
    trunk = spline([(0, .06, .98), (.03, .06, 1.6), (0, .06, 2.45)], 2)
    t.tube("gloss", trunk, [.26, .20, .17, .15, .15], VIOLET, None, 8)
    for x in (-.17, .17): t.tube(TQ, [(p[0] + x * (1.35 - .45 * i / 4), -.1, p[2]) for i, p in enumerate(trunk)], .034, seg=5)
    for s in (1, -1):
        t.tube(TQ, spline([(s * .2, .05, 2.62), (s * .85, .05, 2.75), (s * 1.38, .05, 3.35)], 4), .055)
        for q in (1, -1):
            t.tube(GO, spline([(s * 1.42 + q * .1, .05, 3.6), (s * 1.42 + q * .38, .05, 3.95), (s * 1.42 + q * .62, .05, 4.5)], 3), .05)
    for s in (1, -1):   # roots
        t.tube("gloss", spline([(s * .1, 0, 1.3), (s * .4, -.1, 1.08), (s * .8, -.2, 1.02)], 1), [.12, .1, .04], VIOLET, None, 6)
    node(0, 2.62, .46, ".", TQ)
    node(-1.42, 3.42, .42, "+", GO); node(1.42, 3.42, .42, "-", GO)
    for x, ch in ((-2.08, "3"), (-.78, "4"), (.78, "9"), (2.08, "2")): node(x, 4.72, .47, ch, TQ, col=INDIGO)
    # result plate at the root
    m = at(0, -.72, 1.02)
    t.box("gloss", 1.15, .3, .74, DEEP, m, .05)
    t.tube(GO, [(x, -.17, z + .37) for x, z in rect(1.02, .62, .1, 2)], .03, m=m, seg=5, closed=True)
    for x, ch in ((-.2, "4"), (.2, "9")): sign(t, WI, ch, m @ at(x, -.17, .16, s=.42), .085, 5)
    for a, k in ((200, "balls"), (340, "balls"), (250, "cone"), (290, "cone")):
        topiary(t, at(2.12 * math.cos(D(a)), 2.12 * math.sin(D(a)), .5), k, 1.0 if k == "balls" else .75)
    return I


def m4():
    """What comes first: brackets, then . and :, then + and - on a winners' podium with a start light."""
    I = Isle("m4"); t = I.t
    P = [(-3.0, -.9), (-2.2, -1.9), (2.2, -1.9), (3.0, -.9), (3.0, 1.1), (2.4, 1.7), (-2.4, 1.7), (-3.0, 1.1)]
    slab(t, P, CY, SLATE, INDIGO)
    # chequered start line and lanes
    for i in range(20):
        for k in range(2):
            t.box("matt", .2, .16, .012, CREAM if (i + k) % 2 else NIGHT, at(-1.9 + i * .2, -1.42 + k * .16, .5), 0)
    for x in (-.72, .72): t.box("matt", .05, .75, .012, ICE, at(x, -.85, .5), 0)
    for x, h, no, mat, c, signs in ((0, 2.15, "1", GO, VIOLET, "()"), (-1.42, 1.60, "2", TQ, SLATEL, ".:"), (1.42, 1.12, "3", CY, SLATEL, "+-")):
        b = at(x, .55, .5)
        for k in range(2):   # steps up to the block
            t.box("matt", 1.18, .24, .30 - k * .15, SLATE if k else INDIGO * 1.3, b @ at(0, -.82 - k * .23), .015)
        t.box("gloss", 1.38, 1.4, h, c, b, .05, top=MAUVE)
        t.tube(mat, [(-.66, -.72, .06), (-.66, -.72, h - .07), (.66, -.72, h - .07), (.66, -.72, .06)], .034, m=b, seg=5)
        sign(t, WI, no, b @ at(0, -.72, h - .80, s=.60), .10, 5)
        for q, ch in zip((-.36, .36), signs):
            sign(t, mat, ch, b @ at(q, .1, h + .08, s=1.0 if x else 1.15), .085, 6, 1.75)
        t.box("matt", 1.1, .34, .07, NIGHT, b @ at(0, .1, h), .01)
    # start light
    m = at(2.55, .35, .5)
    t.box("matt", .5, .5, .1, NIGHT, m, .02)
    t.tube("gloss", [(0, 0, .1), (0, 0, 2.2)], .06, STEEL, m, 7)
    t.box("gloss", .56, .34, 1.95, NIGHT, m @ at(0, 0, 2.1), .06, .08, bot=True)
    for k, mat in enumerate((RE, OR, GO, TQ)):
        z = 3.78 - k * .45
        t.ball(mat, (0, -.17, z), .155, m=m, seg=10, rings=6)
        t.box("matt", .36, .16, .03, SLATEL, m @ at(0, -.23, z + .17, 0, -8), 0, bot=True)
    # chequered flag; its x axis stands upright
    f = at(-2.62, .35, .5)
    t.box("matt", .4, .4, .1, NIGHT, f, .02)
    t.tube("gloss", [(0, 0, .1), (0, 0, 3.55)], .042, STEEL, f, 6)
    t.ball("gold", (0, 0, 3.58), .08, GOLD, f, 7, 5)
    q = I.part("swing.flag", f @ at(0, 0, 3.0) @ Matrix.Rotation(D(-90), 4, "Y"))
    # after that rotation local x is up and local z points to -x
    for i in range(5):
        for k in range(4):
            u0, u1, v0, v1 = .05 + i * .26, .05 + (i + 1) * .26, -.45 + k * .225, -.45 + (k + 1) * .225
            wob = lambda u: .09 * math.sin(u * 5)
            q.add("leaf", [(v0, wob(u0), -u0), (v0, wob(u1), -u1), (v1, wob(u1), -u1), (v1, wob(u0), -u0)], [(0, 1, 2, 3)], CREAM if (i + k) % 2 else NIGHT)
    crystal(t, at(-2.35, -1.15, .5), .6, TEAL); crystal(t, at(2.35, -1.15, .5), .5, LILAC)
    return I


def cube(t, m, a, col=SLATEL, top=MAUVE, ch=.05, mat="gloss"):
    t.box(mat, a, a, a, col, m, ch, top=top)


def tread(P, z):
    return [(x, y, z) for x, y in P]


def m5():
    """Powers: 1, 2, 4, 8 cubes, every column doubles the one before. 2 to the power of 3 is 8."""
    I = Isle("m5"); t = I.t
    slab(t, [(-3.0, -1.5), (3.0, -1.5), (3.0, 1.7), (.6, 1.7), (.6, 1.1), (-3.0, 1.1)], TQ)
    a = .62
    for i, (x, n, y) in enumerate(((-2.35, 1, .3), (-1.2, 2, .3), (-.05, 4, .35), (1.55, 4, .55))):
        for k in range(n):
            for dx in ((0,) if i < 3 else (-.36, .36)):
                c = mix(SLATEL, MAUVE, k / 4) if i < 3 else mix(VIOLET, MAUVE, k / 4)
                cube(t, at(x + dx, y, .5 + k * .66), a, c, ICE)
        w = .72 if i < 3 else 1.44
        h = n * .66
        t.tube((TQ, GO, OR, TQ)[i] if i < 3 else GO, [(x - w / 2, y - .36, .55), (x - w / 2, y - .36, .5 + h), (x + w / 2, y - .36, .5 + h), (x + w / 2, y - .36, .55)], .04)
    # 2 with a raised 3
    q = I.part("bob.power", at(-1.45, .4, 3.30))
    q.box("matt", 2.0, .16, 1.75, DEEP, at(0, .1, -.30), .04, bot=True)
    frame(q, TQ, 1.9, 1.65, at(0, .0, -.25), .04, -.02)
    sign(q, GO, "2", at(-.28, -.05, -.08, s=1.1), .10)
    sign(q, WI, "3", at(.42, -.05, .62, s=.6), .11)
    # result on top of the eight
    b = at(1.55, .55, 3.18)
    t.box("matt", 1.1, .3, 1.25, DEEP, b, .04)
    frame(t, GO, 1.0, 1.12, b @ at(0, -.15, .07), .04)
    sign(t, WI, "8", b @ at(0, -.19, .17, s=.9), .10)
    for x in (-2.4, 2.55): crystal(t, at(x, -1.0, .5), .6, TEAL if x < 0 else LILAC)
    return I


def m6():
    """Error detective: art deco office under a hat, with a magnifying glass over the calculation."""
    I = Isle("m6"); t = I.t
    slab(t, rect(5.8, 4.0, .9, 2), OR, lin("#4a3a86"), INDIGO)
    b = at(-.95, .65, .5)
    for i, (w, d, z0, z1, c) in enumerate(((2.9, 1.9, 0, 1.3, SLATEL), (2.3, 1.55, 1.3, 2.35, MAUVE), (1.6, 1.2, 2.35, 3.05, ICE))):
        t.prism("matt", rect(w, d), z0, z1, c, b, 0)
        t.box("gold", w + .1, d + .1, .1, GOLD, b @ at(0, 0, z1 - .05), 0, bot=True)
    for s in (1, -1):   # ribs and windows
        for x, z0, z1, y in ((1.18, .1, 1.25, -.97), (.92, 1.35, 2.3, -.795), (.62, 2.4, 3.0, -.62)):
            t.box("matt", .12, .08, z1 - z0, DEEP, b @ at(s * x, y, z0), 0)
        for z, h, x, y in ((.45, .55, .80, -.955), (1.55, .5, .52, -.78)):
            pane(t, WI, .38, h, b @ at(s * x, y - .01, z))
    t.box("matt", .66, .1, .98, DEEP, b @ at(0, -.96, 0), 0); pane(t, TQ, .42, .72, b @ at(0, -1.02, .08))
    t.tube(TQ, [(-.72, -.63, 2.45), (-.72, -.63, 2.95)], .03, m=b); t.tube(OR, [(0, -.80, 1.42), (0, -.80, 2.25)], .045, m=b)
    # hat
    h = b @ at(0, 0, 3.02, 0, 0, -7)
    el = lambda r, z, k=.8: [(r * x, r * y * k, z) for x, y in circ(1, 14)]
    t.rings("matt", [el(.75, .0), el(1.42, .10), el(1.38, .17), el(.80, .13)], [NIGHT, VIOLET, LILAC, VIOLET], h, top=False)
    t.rings("matt", [el(.80, .12), el(.76, .38)], [GOLD, GOLD], h, top=False)
    t.rings("matt", [el(.76, .38), el(.70, .82), el(.52, 1.0), el(.25, .84)], [LILAC * .85, LILAC, MAUVE, VIOLET], h)
    # magnifying glass, leaning on the plate
    g = at(1.55, -.35, 2.35, 0, 0, 22)
    t.prism("gloss", circ(1.0, 18), 0, .06, INDIGO, g @ at(0, .05, 0, 0, 90), 0)
    t.tube("gold", [(x, 0, z) for x, z in circ(1.12, 18)], .15, GOLD, g, 6, True)
    t.tube(TQ, [(x, -.13, z) for x, z in circ(1.10, 18)], .045, m=g, closed=True)
    t.tube("gloss", [(0, 0, -1.25), (0, 0, -2.0)], .16, NIGHT, g, 7)
    t.tube("gold", [(0, 0, -1.18), (0, 0, -1.36)], .20, GOLD, g, 7)
    u = g @ at(0, -.06, 0, 0, 0, -22)
    sign(t, OR, "?", u @ at(0, 0, -.62, s=1.25), .10)
    # trail of clues to the door
    for i in range(5):
        x, y = -.85 + i * .34, -1.42 + (i % 2) * .16
        t.add("matt", [(x + u_ * .13, y + v * .07, .512) for u_, v in circ(1, 6)], [tuple(range(6))], GOLD)
    topiary(t, at(-2.45, -1.2, .5), "balls", 1.2)
    lantern(t, at(2.45, .95, .5), 2.0)
    return I


def m7():
    """Swap and regroup: a turntable changes the places of 3 and 5, the sum above stays 8."""
    I = Isle("m7"); t = I.t
    slab(t, circ(2.7, 8, .5), CY)
    t.prism("gloss", circ(2.15, 16), .5, .66, SLATEL, ch=.02, top=NIGHT)
    t.tube(TQ, tread(circ(2.18, 18), .60), .04, closed=True)
    # table with two towers; digits on both sides so that every half turn reads the same way
    q = I.part("spin.table", at(0, 0, .66))
    q.prism("gloss", circ(1.95, 16), 0, .14, VIOLET, ch=.02, top=SLATE)
    for s, ch, mat, col in ((-1, "3", GO, SLATEL), (1, "5", TQ, MAUVE)):
        m = at(s * 1.12, 0, .14)
        q.box("gloss", 1.15, .8, 1.5, col, m, .05, top=ICE)
        for f in (0, 180):
            sign(q, mat, ch, m @ at(0, 0, 0, f) @ at(0, -.42, .22, s=1.05), .10)
    for f in (0, 180): sign(q, WI, "+", at(0, 0, 0, f) @ at(0, -.36, .34, s=.85), .13)
    # two arrows chase each other around a mast
    t.tube("gloss", [(0, 0, .7), (0, 0, 3.4)], .10, STEEL, None, 6)
    for k, mat in ((0, OR), (180, TQ)):
        m = at(0, 0, 2.95, k)
        R = 1.75
        A = [(R * math.cos(D(a)), R * math.sin(D(a)), .0) for a in range(12, 150, 17)]
        t.tube(mat, A, .09, m=m)
        e = A[-1]; d = D(148 + 90)
        ux, uy = math.cos(d), math.sin(d)
        t.lathe(mat, [(.36, 0), (.001, .72)], 6, WHITE, m @ at(*e) @ Vector((ux, uy, 0)).to_track_quat("Z", "Y").to_matrix().to_4x4())
    # sum
    b = at(0, -.05, 3.35)
    t.box("gloss", 1.35, .36, 1.35, DEEP, b, .05, bot=True)
    frame(t, GO, 1.22, 1.22, b @ at(0, -.18, .065), .045)
    sign(t, WI, "8", b @ at(0, -.22, .18, s=1.0), .10)
    for a in (205, 335): crystal(t, at(2.35 * math.cos(D(a)), 2.35 * math.sin(D(a)) - .0, .5), .5, TEAL)
    return I


def m8():
    """Rearranging: three wagons, each number travels with the sign in front of it."""
    I = Isle("m8"); t = I.t
    slab(t, [(-3.1, -1.25), (3.1, -1.25), (3.1, .7), (2.3, 1.6), (-2.3, 1.6), (-3.1, .7)], GO)
    for y in (-.35, .95):
        z = .5 if y < 0 else .95
        if y > 0: t.box("matt", 4.6, 1.0, .45, SLATE, at(0, .98, .5), .02, top=INDIGO)
        L = 6.0 if y < 0 else 4.6
        for i in range(12 if y < 0 else 9): t.box("matt", .16, .9, .05, SLATEL, at(-L / 2 + .25 + i * (L - .5) / (11 if y < 0 else 8), y, z), 0)
        for s in (-.3, .3): t.box("gloss", L, .07, .11, STEEL, at(0, y + s, z + .04), 0)
    for x, ch, mat, col in ((-1.98, ("+", "9"), TQ, TEAL * .8), (0, ("-", "4"), OR, VIOLET), (1.98, ("+", "6"), TQ, TEAL * .8)):
        w = at(x, -.35, .66)
        t.box("matt", 1.75, .8, .16, NIGHT, w @ at(0, 0, .16), 0, bot=True)
        t.box("gloss", 1.72, .85, 1.12, col, w @ at(0, 0, .32), .05, top=ICE)
        for s in (-.52, .52): t.prism("gold", circ(.21, 9), 0, .1, GOLD, w @ at(s, -.36, .2, 0, 90), 0)
        for k, c in enumerate(ch): sign(t, GO if k == 0 else WI, c, w @ at(-.42 + k * .82, -.45, .46, s=.82), .10)
        if x < 1: t.box("matt", .3, .14, .1, NIGHT, w @ at(1.0, 0, .2), 0)
    # shunting engine on the upper track
    e = at(-.85, .95, 1.1)
    t.box("gloss", 2.0, .85, .75, GOLD * .9, e @ at(0, 0, .2), .05)
    t.box("matt", 2.1, .9, .16, NIGHT, e @ at(0, 0, .06), 0)
    t.box("gloss", .95, .95, 1.35, GOLD * .9, e @ at(-.5, 0, .2), .05); t.box("matt", 1.1, 1.1, .12, NIGHT, e @ at(-.5, 0, 1.55), .02)
    pane(t, WI, .6, .42, e @ at(-.5, -.485, 1.0))
    t.lathe("matt", [(.14, .9), (.14, 1.35), (.2, 1.45)], 7, NIGHT, e @ at(.6))
    # signal gantry with the exchange arrow
    for x in (-2.55, 2.55): t.box("gloss", .16, .16, 3.35, STEEL, at(x, .35, .5), 0)
    t.box("gloss", 5.3, .22, .2, STEEL, at(0, .35, 3.75), 0, bot=True)
    for x, mat in ((-2.0, TQ), (2.0, OR)):
        t.box("matt", .42, .2, .8, NIGHT, at(x, .35, 2.95), 0, bot=True)
        t.ball(mat, (x, .24, 3.5), .13); t.ball(GO, (x, .24, 3.15), .13)
    A = [(1.25 * math.cos(D(a)), .3, 3.95 + .95 * math.sin(D(a))) for a in range(15, 166, 25)]
    t.tube(GO, A, .08)
    for s in (1, -1): t.lathe(GO, [(.24, 0), (.001, .42)], 6, WHITE, at(s * 1.25, .3, 4.3, 0, 180, -s * 10))
    crystal(t, at(-2.75, -.98, .5), .4, LILAC); topiary(t, at(2.35, 1.0, .5), "cone", 1.6)
    return I


def m9():
    """Plus and minus brackets: two giant brackets form a lock with a gate."""
    I = Isle("m9"); t = I.t
    for s in (1, -1):
        P = [(.95, -1.7), (2.3, -1.7), (3.0, -1.0), (3.0, 1.1), (2.3, 1.8), (.95, 1.8)]
        slab(t, P if s > 0 else [(-x, y) for x, y in P[::-1]], TQ if s > 0 else OR)
        # bracket: thick band with light on its inner and outer edge
        b = at(s * 1.75, .1, .5)
        Z = np.linspace(-1, 1, 9)
        C = [(s * (.62 * (1 - z * z) - .15), 2.3 + 2.15 * z) for z in Z]
        L = [(x - .24, z) for x, z in C]; R = [(x + .24, z) for x, z in C]
        V = [(x, y, z) for y in (-.3, .3) for x, z in L + R]
        n = 9
        F = [f for i in range(n - 1) for f in ((i, n + i, n + i + 1, i + 1), (2 * n + i + 1, 3 * n + i + 1, 3 * n + i, 2 * n + i), (2 * n + i, i, i + 1, 2 * n + i + 1), (n + i, 3 * n + i, 3 * n + i + 1, n + i + 1))]
        F += [(n - 1, 2 * n - 1, 4 * n - 1, 3 * n - 1), (0, 2 * n, 3 * n, n)]
        t.add("gloss", V, F, np.array([mix(VIOLET, MAUVE, z / 5) for _, _, z in V]), b)
        for K, mat in ((L, GO), (R, GO)): t.tube(mat, [(x, -.33, z) for x, z in K], .055, m=b)
        t.box("gloss", 1.1, 1.1, .32, SLATEL, b @ at(-s * .15), .04)
        # control desk with the sign in front of the bracket
        k = at(s * 2.45, -1.1, .5)
        t.box("gloss", .85, .4, .95, INDIGO, k, .04)
        frame(t, TQ if s > 0 else OR, .75, .82, k @ at(0, -.2, .07), .035)
        sign(t, WI, "-" if s < 0 else "+", k @ at(0, -.24, .16, s=.66), .14)
        topiary(t, at(s * 2.45, .95, .5), "cone", 1.5)
    # gate and walkway
    for y in (.72,): t.box("gloss", 2.1, .34, .16, SLATEL, at(0, y, 1.55), .02, bot=True)
    railing(t, [(-.95, .58, 1.7), (0, .58, 1.7), (.95, .58, 1.7)], .42, ICE)
    g = I.part("bob.gate", at(0, .5, -.15))
    g.box("gloss", 1.86, .14, 1.7, TEAL * .8, None, 0, bot=True)
    for x in (-.5, 0, .5): g.box("matt", .1, .06, 1.6, NIGHT, at(x, -.09), 0)
    g.tube(TQ, [(-.88, -.12, 1.58), (.88, -.12, 1.58)], .05)
    # signs that pass the gate
    for x, z, ch, mat in ((-.42, 2.75, "+", TQ), (.42, 2.75, "-", OR)): sign(t, mat, ch, at(x, .1, z, s=.95), .13)
    return I


def m10():
    """Clever calculation: a slide brings balls together that make a round number: 4 times 25 is 100."""
    I = Isle("m10"); t = I.t
    P = circ(2.75, 20)
    slab(t, P, CY, SLATE, SLATEL)
    # pool
    t.prism("gloss", circ(1.75, 18), .5, .78, ICE, at(-.55, -.55), .0)
    t.add("gloss", [(x - .55, y - .55, .79) for x, y in circ(1.52, 18)], [tuple(range(18))], TEAL)
    t.tube(TQ, [(x - .55, y - .55, .80) for x, y in circ(1.55, 18)], .045, closed=True)
    # tower and spiral slide
    c = (1.25, .85)
    t.tube("gloss", [(*c, .5), (*c, 4.35)], .16, STEEL, None, 7)
    n = 22
    pts, V, F, C = [], [], [], []
    for i in range(n + 1):
        u = i / n
        a = D(80 + 560 * u); z = 4.0 - 2.75 * u - .35 * u * u
        r = .95 + .25 * u
        ctr = np.array([c[0] + r * math.cos(a), c[1] + r * math.sin(a), z]); o = np.array([math.cos(a), math.sin(a), 0])
        V += [ctr - o * .34 + (0, 0, .20), ctr - o * .20, ctr + o * .20, ctr + o * .34 + (0, 0, .28)]
        C += [ICE, MAUVE, MAUVE, ICE]
        pts.append(ctr + o * .35 + (0, 0, .30))
    for i in range(n):
        for k in range(3): F.append((4 * i + k, 4 * i + k + 1, 4 * i + 5 + k, 4 * i + 4 + k))
    t.add("leaf", V, F, np.array(C) * .9)
    t.tube(OR, pts[::1], .045)
    t.box("gloss", 1.3, 1.1, .12, SLATEL, at(c[0], c[1] + .25, 4.0), .02, bot=True)
    # round number on the top
    b = at(c[0] - .15, c[1] + .1, 4.25)
    t.box("gloss", 2.35, .3, 1.15, DEEP, b, .05, bot=True)
    frame(t, GO, 2.24, 1.03, b @ at(0, -.15, .06), .045)
    number(t, WI, "100", b @ at(0, -.19, .19, s=.78), .10, .85)
    # balls: 4 and 25 belong together
    for x, y, z, r, ch, col in ((-1.45, -.95, 1.28, .62, "4", CORAL), (.05, -1.0, 1.33, .68, "25", GOLD)):
        t.ball("gloss", (x, y, z), r, col, None, 10, 8)
        t.prism("matt", circ(r * .66, 10), 0, r * .34, CREAM, at(x, y - r * .68, z, 0, 90), 0)
        for i, q in enumerate(ch):
            for s in SIGNS[q]: stroke(t, NIGHT, s, at(x + (i - (len(ch) - 1) / 2) * .42, y - r * 1.02 - .015, z - .30, s=.60), .075)
    sign(t, TQ, ".", at(-.72, -1.35, 1.0, s=.6), .10, dot=2.0)
    for x, y, r, col in ((-1.35, .35, .40, TEAL), (-.45, .45, .34, LILAC), (-.95, .72, .30, CREAM)): t.ball("gloss", (x, y, .72 + r), r, col, None, 8, 6)
    topiary(t, at(-2.0, 1.2, .5), "balls", 1.5); crystal(t, at(1.95, -1.25, .5), .55, LILAC)
    return I


def stroke(t, col, pts, m, w=.06):
    """Flat painted line in the x-z plane."""
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        a, b = np.array([x0 - .31, z0]), np.array([x1 - .31, z1])
        d = (b - a) / max(1e-6, np.linalg.norm(b - a)) * w * .7
        n = np.array([-d[1], d[0]])
        t.add("matt", [(p[0], 0, p[1]) for p in (a - d - n, b + d - n, b + d + n, a - d + n)], [(0, 1, 2, 3)], col, m)


def m11():
    """Written calculation: an abacus whose beads show 2413, digit under digit, next to a till."""
    I = Isle("m11"); t = I.t
    slab(t, rect(6.0, 3.2), GO)
    t.box("gloss", 4.9, 1.3, .3, SLATEL, at(-.45, .55, .5), .04)
    b = at(-.45, .55, .8)
    for s in (1, -1): t.box("gold", .24, .4, 3.85, GOLD, b @ at(s * 2.15), .03)
    for z in (0, 3.65): t.box("gold", 4.7, .46, .26, GOLD, b @ at(0, 0, z), .03, bot=True)
    t.box("gloss", 4.1, .3, .14, SLATE, b @ at(0, 0, 1.05), 0, bot=True)
    frame(t, TQ, 4.5, 3.75, b @ at(0, -.2, .07), .045)
    for i, d in enumerate((2, 4, 1, 3)):
        x = -1.5 + i * 1.0
        t.tube("matt", [(x, 0, 1.15), (x, 0, 3.7)], .04, STEEL, b)
        for k in range(5):
            z = 1.19 + k * .30 if k < d else 3.62 - (5 - k) * .30
            c = (CORAL, GOLD, TEAL, LILAC)[i] if k < d else INDIGO * 1.6
            t.lathe("gloss", [(.14, 0), (.36, .14), (.14, .28)], 8, c, b @ at(x, 0, z))
        sign(t, WI if i % 2 == 0 else GO, str(d), b @ at(x, -.12, .30, s=.68), .11)
    # till
    k = at(2.28, -.72, .5)
    t.box("gloss", 1.2, 1.15, .42, VIOLET, k, .04); t.box("gold", .3, .06, .08, GOLD, k @ at(0, -.58, .2), 0)
    V = [(-.55, -.5, .42), (.55, -.5, .42), (.55, .5, 1.12), (-.55, .5, 1.12), (.55, .5, .42), (-.55, .5, .42)]
    t.add("gloss", V, [(0, 1, 2, 3), (1, 4, 2), (0, 3, 5), (4, 5, 3, 2)], MAUVE, k)
    for r in range(3):
        for i in range(3): t.box("matt", .24, .2, .07, (CREAM, GOLD, CREAM)[(i + r) % 3], k @ at(-.32 + i * .32, -.32 + r * .3, .56 + r * .21, 0, 35), 0)
    t.box("matt", 1.05, .2, .5, DEEP, k @ at(0, .42, 1.1), .02)
    number(t, TQ, "+-", k @ at(0, .30, 1.17, s=.36), .13, 1.1)
    t.add("leaf", [(-.3, .42, 1.6), (.3, .42, 1.6), (.3, .30, 2.15), (-.3, .30, 2.15)], [(0, 1, 2, 3)], CREAM, k)
    topiary(t, at(-2.55, -1.1, .5), "cone", .8); crystal(t, at(.7, -1.05, .5), .5, TEAL)
    return I


def m12():
    """Newspaper detective: news stand with a printing press, the sheet runs over the rollers."""
    I = Isle("m12"); t = I.t
    slab(t, [(-2.95, -1.1), (-2.2, -1.75), (.4, -1.75), (.9, -1.2), (3.0, -1.2), (3.0, 1.7), (-2.4, 1.7), (-2.95, 1.1)], OR)
    # six-sided stand
    b = at(-1.45, .15, .5)
    H = circ(1.12, 6, 0)
    t.prism("matt", H, 0, .85, VIOLET, b, 0, top=MAUVE)
    t.prism("matt", circ(1.24, 6), .85, .97, ICE, b, .02, bot=True)
    for x, y in circ(1.0, 6): t.box("matt", .12, .12, 1.2, SLATE, b @ at(x, y, .95), 0)
    t.prism(WI, circ(.72, 6), .97, 2.1, WHITE, b, 0)
    for i in range(12):   # striped awning
        a = [TAU * (i + d) / 12 for d in (0, 1)]
        q = lambda r, z: [(r * math.cos(w), r * math.sin(w), z) for w in a]
        A, B_, C_ = q(1.05, 2.45), q(1.62, 2.12), q(1.62, 1.94)
        t.add("leaf", [A[0], A[1], B_[0], B_[1], C_[0], C_[1]], [(1, 0, 2, 3), (3, 2, 4, 5)], TEAL if i % 2 else ICE, b)
    t.lathe("gloss", [(1.1, 2.4), (.95, 2.75), (.5, 3.05), (.12, 3.2), (.12, 3.5), (.001, 3.62)], 12, INDIGO * 1.3, b)
    t.tube(GO, [(x, y, 2.46) for x, y in circ(1.10, 12)], .045, m=b, closed=True)
    for i, (x, c) in enumerate(((-.5, CREAM), (0, MINT), (.5, CREAM))): t.box("matt", .4, .06, .5, c, b @ at(x, -1.02, .3, 0, 12), 0)
    s = I.part("bob.sign", b @ at(0, 0, 3.95))
    s.box("matt", 1.0, .16, .8, DEEP, None, .03, bot=True)
    frame(s, OR, .92, .72, at(0, -.08, .04), .04, -.02); sign(s, WI, "?", at(0, -.12, .12, s=.56), .13)
    # press: two rollers and a sheet that rises above them
    p = at(1.65, .55, .5)
    for q in (1, -1): t.box("gloss", .16, 1.5, 2.0, SLATEL, p @ at(q * 1.12), .03)
    t.box("gloss", 2.1, 1.2, .55, SLATE, p, 0)
    for y, z, r, c in ((-.42, .98, .34, STEEL), (.25, 1.55, .38, STEEL)):
        t.tube("gloss", [(-1.05, y, z), (1.05, y, z)], r, c, p, 6)
    t.tube("matt", [(-1.0, -1.05, .34), (1.0, -1.05, .34)], .34, CREAM, p, 6)
    for q in (1, -1): t.tube("matt", [(q * 1.0, -1.05, .34), (q * 1.02, -1.05, .34)], .12, WOODD, p, 6)
    S = [(-1.05, .68), (-.80, 1.0), (-.42, 1.36), (-.05, 1.62), (.02, 2.1), (.10, 3.0), (.10, 3.9), (.30, 4.15)]
    for (y0, z0), (y1, z1) in zip(S, S[1:]):
        t.add("leaf", [(-.92, y0, z0), (.92, y0, z0), (.92, y1, z1), (-.92, y1, z1)], [(0, 1, 2, 3)], PLASTER, p)
    y = .0
    f = p @ at(0, .07, 2.15)
    t.add("matt", [(x, -.08, z) for x, z in ((-.78, 1.42), (.78, 1.42), (.78, 1.66), (-.78, 1.66))], [(0, 1, 2, 3)], NIGHT, f)   # headline without words
    t.add("matt", [(x, -.08, z) for x, z in ((-.78, .62), (-.05, .62), (-.05, 1.28), (-.78, 1.28))], [(0, 1, 2, 3)], TEAL, f)
    for i in range(4): pane(t, "matt", .68 if i < 3 else .4, .07, f @ at(.42 if i < 3 else .28, -.08, 1.18 - i * .17), SLATE)
    for i in range(3): pane(t, "matt", 1.55 if i < 2 else .9, .07, f @ at(0 if i < 2 else -.33, -.08, .44 - i * .17), SLATE)
    frame(t, TQ, 1.98, 1.92, f @ at(0, -.07, -.05), .04)
    topiary(t, at(2.6, -.85, .5), "cone", 1.0)
    return I


def ma_finale():
    """Arcade palace: a giant calculator inside a stepped portal of light."""
    I = Isle("ma-finale"); t = I.t
    slab(t, [(-3.2, -.7), (-2.2, -1.9), (2.2, -1.9), (3.2, -.7), (3.2, 1.3), (2.5, 2.0), (-2.5, 2.0), (-3.2, 1.3)], GO)
    for k, (w, d, z) in enumerate(((4.6, 2.9, .68), (4.1, 2.5, .86))):
        t.box("gloss", w, d, .18, (SLATEL, MAUVE)[k], at(0, .35, z - .18), .02)
    # stepped portal
    for k, (w, h, y, c) in enumerate(((2.75, 3.0, .75, SLATE), (2.15, 3.85, .95, VIOLET), (1.5, 4.55, 1.15, LILAC))):
        t.box("gloss", 2 * w, .5, h, c, at(0, y, .8), .04)
        y0 = y - .29
        t.tube((TQ, OR, GO)[k], [(-w + .12, y0, .85), (-w + .12, y0, .8 + h - .12), (w - .12, y0, .8 + h - .12), (w - .12, y0, .85)], .055)
    for s in (1, -1):   # side towers
        m = at(s * 2.62, .55, .5)
        t.prism("gloss", circ(.46, 8, .5), 0, 2.9, SLATEL, m, .03)
        t.lathe("gold", [(.58, 2.9), (.58, 3.02), (.42, 3.1), (.001, 3.75)], 8, GOLD, m)
        for z in (.8, 1.5, 2.2): t.tube(TQ, [(x, y, z) for x, y in circ(.47, 8, .5)], .035, m=m, closed=True)
    # calculator
    c = at(0, .0, .86, 0, -5)
    t.box("gloss", 2.7, .42, 3.55, INDIGO, c, .08)
    t.box("matt", 2.3, .06, .82, NIGHT, c @ at(0, -.22, 2.52), 0)
    frame(t, TQ, 2.36, .88, c @ at(0, -.24, 2.49), .04)
    number(t, GO, "100", c @ at(.38, -.28, 2.65, s=.56), .11, .95)
    keys = ("789:", "456.", "123-", "0()+")
    for r, row in enumerate(keys):
        for i, ch in enumerate(row):
            m = c @ at(-.90 + i * .60, -.21, 1.92 - r * .56)
            op = not ch.isdigit()
            t.box("matt", .48, .12, .44, (CORAL if i == 3 else SLATEL) if op else CREAM, m @ at(0, -.05), 0, bot=True)
            q = m @ at(0, -.118, .08, s=.28)
            for s in SIGNS[ch]:
                if isinstance(s, tuple): t.add("matt", [(s[0] - .31 + x, 0, s[1] + z) for x, z in circ(.14, 6)], [tuple(range(6))], CREAM if op else NIGHT, q)
                else: stroke(t, CREAM if op else NIGHT, s, q, .09)
    # crown: the four signs
    q = I.part("bob.crown", at(0, .85, 5.5))
    for i, ch in enumerate("+-.:"): sign(q, (GO, TQ)[i % 2], ch, at(-1.2 + i * .8, 0, 0, s=.72), .13)
    for s in (1, -1):
        topiary(t, at(s * 1.95, -1.35, .5), "balls", 1.3)
        crystal(t, at(s * 2.65, -.6, .5), .5, TEAL)
    return I


# ============================================================ lean export
def corners(o):
    """Triangles of an object per material: positions, int8 normals, uint8 colours, indices (glTF axes, local space)."""
    me = o.data
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    tl, tm = np.empty(n * 3, int), np.empty(n, int)
    me.loop_triangles.foreach_get("loops", tl); me.loop_triangles.foreach_get("material_index", tm)
    lv = np.empty(len(me.loops), int); me.loops.foreach_get("vertex_index", lv)
    nr = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get("vector", nr)
    c = np.empty(len(me.vertices) * 4, np.float32); me.color_attributes["Col"].data.foreach_get("color", c)
    ax = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    P, N, C = ax(coords(me)), ax(nr.reshape(-1, 3)), c.reshape(-1, 4)
    out = []
    for i, m in enumerate(me.materials):
        L = tl.reshape(-1, 3)[tm == i].ravel()
        if not len(L): continue
        key = np.concatenate([np.round(P[lv[L]] * 2000), np.round(N[L] * 127), np.round(np.clip(C[lv[L], :3], 0, 1) * 255)], 1).astype(int)
        u, ix = np.unique(key, axis=0, return_inverse=True)
        T = ix.reshape(-1, 3)
        T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
        out.append((m.name.split(".0")[0], (u[:, :3] / 2000).astype("f4"), u[:, 3:6].astype("i1"), u[:, 6:].astype("u1"), T))
    return out


def write_glb(path, roots):
    """Neon primitives carry no colours, normals are 8 bit: about half the size of the stock exporter."""
    blob, views, acc, nodes, meshes, mats, used = bytearray(), [], [], [], [], [], {}
    def put(a, typ, ct, target, stride=None, **kw):
        while len(blob) % 4: blob.append(0)
        v = dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target)
        if stride: v["byteStride"] = stride
        blob.extend(np.ascontiguousarray(a).tobytes()); views.append(v)
        acc.append(dict(bufferView=len(views) - 1, componentType=ct, count=len(a), type=typ, **kw))
        return len(acc) - 1
    pad = lambda a, v: np.concatenate([a, np.full((len(a), 1), v, a.dtype)], 1)
    def mat(name):
        if name not in used:
            used[name] = len(mats)
            if name.startswith("neon."):
                k = name[5:]
                e = lin(NEON[k] if k in NEON else SUN[int(k[3])])
                mats.append(dict(name=name, emissiveFactor=[round(float(x), 4) for x in e], pbrMetallicRoughness=dict(baseColorFactor=[0, 0, 0, 1], metallicFactor=0, roughnessFactor=.5)))
            else:
                r, me = dict(matt=(.75, 0), gloss=(.22, 0), gold=(.3, .35), leaf=(.6, 0))[name]
                mats.append(dict(name=name, doubleSided=name == "leaf", pbrMetallicRoughness=dict(metallicFactor=me, roughnessFactor=r)))
        return used[name]
    def node(o, name):
        ps = []
        for m, V, N, C, T in corners(o):
            A = dict(POSITION=put(V, "VEC3", 5126, 34962, min=V.min(0).tolist(), max=V.max(0).tolist()), NORMAL=put(pad(N, 0), "VEC3", 5120, 34962, 4, normalized=True))
            if not m.startswith("neon."): A["COLOR_0"] = put(pad(C, 255), "VEC4", 5121, 34962, normalized=True)
            big = len(V) > 65535
            ps.append(dict(attributes=A, material=mat(m), indices=put(T.ravel().astype("u4" if big else "u2"), "SCALAR", 5125 if big else 5123, 34963)))
        meshes.append(dict(name=name, primitives=ps))
        d = dict(name=name, mesh=len(meshes) - 1)
        nodes.append(d)
        return d, len(nodes) - 1
    top = []
    for o in roots:
        d, i = node(o, o.name)
        top.append(i)
        kids = []
        for c in o.children:
            k, j = node(c, c.name.split(".0")[0])
            kids.append(j)
            loc, q, _ = c.matrix_local.decompose()
            k["translation"] = [round(v, 5) for v in (loc.x, loc.z, -loc.y)]
            if abs(q.w) < .99999: k["rotation"] = [round(v, 6) for v in (q.x, q.z, -q.y, q.w)]
        if kids: d["children"] = kids
    while len(blob) % 4: blob.append(0)
    G = dict(asset=dict(version="2.0"), extensionsUsed=["KHR_mesh_quantization"], extensionsRequired=["KHR_mesh_quantization"], scene=0, scenes=[dict(nodes=top)],
             nodes=nodes, meshes=meshes, materials=mats, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    js = json.dumps(G, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sIIII", b"glTF", 2, 28 + len(js) + len(blob), len(js), 0x4E4F534A) + js + struct.pack("<II", len(blob), 0x004E4942) + bytes(blob))


# ============================================================ overview
def overview(objs, name, yaw=0.0, px=640):
    """Same camera and scale for every island, close to the view on the map."""
    sc = bpy.context.scene
    tmp = tempfile.mkdtemp(prefix="islands-")
    r = sc.render
    r.engine, r.resolution_x, r.resolution_y = "BLENDER_EEVEE", px, px * 15 // 16
    r.image_settings.file_format = "PNG"
    sc.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    bg = next(q for q in w.node_tree.nodes if q.type == "BACKGROUND")
    bg.inputs[0].default_value, bg.inputs[1].default_value = (*lin("#3b2c78"), 1), 1.1
    for d, c, p in (((.45, .8, -.6), "#f0e4ff", 2.6), ((-.6, -.55, -.35), "#ff9a50", 2.0)):
        l = bpy.data.lights.new("s", "SUN"); l.energy, l.color, l.use_shadow = p, lin(c), False
        o = bpy.data.objects.new("s", l); sc.collection.objects.link(o)
        o.rotation_euler = Vector(d).to_track_quat("-Z", "Y").to_euler()
    bpy.ops.mesh.primitive_plane_add(size=60)
    sea = bpy.context.object
    m = bpy.data.materials.new("sea"); m.use_nodes = True
    b = next(q for q in m.node_tree.nodes if q.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (*lin("#101a4a"), 1), .35
    sea.data.materials.append(m)
    c = bpy.data.cameras.new("c"); c.type, c.ortho_scale, c.clip_end = "ORTHO", 8.0, 200
    cam = bpy.data.objects.new("c", c); sc.collection.objects.link(cam); sc.camera = cam
    dirn = Vector((math.sin(D(yaw)) * math.cos(D(19)), -math.cos(D(yaw)) * math.cos(D(19)), math.sin(D(19))))
    cam.location = Vector((0, 0, 2.55)) + dirn * 40
    cam.rotation_euler = (-dirn).to_track_quat("-Z", "Y").to_euler()
    family = lambda o: [o, *o.children]
    for o in objs:
        for q in family(o): q.hide_render = True
    for i, o in enumerate(objs):
        for q in family(o): q.hide_render = False
        r.filepath = os.path.join(tmp, "t%02d.png" % i)
        bpy.ops.render.render(write_still=True)
        for q in family(o): q.hide_render = True
    n = len(objs)
    cols = 4 if n > 3 else n
    rows = math.ceil(n / cols)
    out = os.path.join(ROOT, "shots", "islands"); os.makedirs(out, exist_ok=True)
    png = os.path.join(tmp, "o.png")
    W0 = px * cols
    per = min(n, W0 // 120)
    small = math.ceil(n / per)
    flt = ("[0]format=gbrp,split=2[a][b];[b]colorlevels=rimin=.5:gimin=.5:bimin=.5,gblur=sigma=9[c];[a][c]blend=all_mode=screen:all_opacity=.6,split=2[p][q];"
           "[p]tile=%dx%d:color=0x0b1030[x];[q]scale=120:-2:flags=area,tile=%dx%d:color=0x0b1030,pad=%d:ih+24:(ow-iw)/2:12:color=0x0b1030[y];[x][y]vstack" % (cols, rows, per, small, W0))
    subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", os.path.join(tmp, "t%02d.png"), "-filter_complex", flt, "-frames:v", "1", png], check=True)
    subprocess.run(["cwebp", "-quiet", "-q", "88", "-metadata", "none", png, "-o", os.path.join(out, name + ".webp")], check=True)
    print("ISLES overview", name)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only"); ap.add_argument("--overview"); ap.add_argument("--yaw", type=float, default=0, help="turn the overview camera"); ap.add_argument("--px", type=int, default=640, help="width of one picture"); ap.add_argument("--no-export", action="store_true")
    a = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    reset(); make_materials()
    built = {}
    for world, keys in FILES.items():
        for k in keys:
            fn = globals().get(k.replace("-", "_"))
            if not fn or (a.only and k not in a.only.split(",")): continue
            built[k] = o = fn().done()
            tris = sum(len(p.vertices) - 2 for q in [o, *o.children] for p in q.data.polygons)
            print("ISLES %-10s %5d triangles, %d + %d parts" % (k, tris, len(o.data.materials), sum(len(c.data.materials) for c in o.children)))
        roots = [built[k] for k in keys if k in built]
        if roots and not a.no_export and not a.only:
            path = os.path.join(MODELS, "islands-%s.glb" % world)
            write_glb(path, roots)
            print("ISLES", os.path.basename(path), os.path.getsize(path) // 1000, "kB")
    if a.overview: overview(list(built.values()), a.overview, a.yaw, a.px)


if __name__ == "__main__":
    main()
