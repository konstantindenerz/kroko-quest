# Builds one island model per topic: warm places by the sea for English, geometric machines for maths.
# Usage: Blender -b --factory-startup -P 3d/build_islands.py -- [--only s1,m3,...] [--overview NAME] [--no-export]
#   -> public/models/islands-en-w1.glb, public/models/islands-ma-w1.glb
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
import build_world as W
from build_world import *

ROOT = os.path.normpath(os.path.join(HERE, ".."))
MODELS = os.path.join(ROOT, "public", "models")
FILES = {"en-w1": ["s%d" % i for i in range(1, 13)] + ["en-finale"], "ma-w1": ["m%d" % i for i in range(1, 13)] + ["ma-finale"]}

# English: sun-bleached wood, terracotta and sand. Maths: cool slabs with exact edges.
TERRA, TERRAD, CORAL, BLOND, PLASTER = map(lin, ("#c8613f", "#8a3f3c", "#ee8a5e", "#d9a878", "#f7e3c4"))
STONE, STONED, BRICK = map(lin, ("#c79f86", "#7d5a6b", "#a5503f"))
SLATE, SLATEL, ICE, INDIGO = map(lin, ("#3a3f8c", "#5b67c4", "#c4d2ff", "#262a6b"))
LEAF, LEAFD = lin("#2fb98c"), lin("#0b6d6c")


# ------------------------------------------------------------ containers
class Isle:
    """A template with moving children."""
    def __init__(s, key):
        s.key, s.t, s.moving = key, Template("isle." + key), []

    def part(s, name, m):
        t = Template(name)
        s.moving.append((t, m))
        return t

    def done(s):
        root = s.t.done()
        for t, m in s.moving:
            o = t.done()
            o.parent = root
            o.matrix_local = m
        return root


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
    P = rect(w, h, r, 4)   # starts with the lower right corner, so the bottom edge closes the outline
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
    t.prism(mat, P, 0, th, col, None, .02, bot=True)
    t.prism("matt", circ(R * .62, 16), th * .8, th + .015, hub, None, 0)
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
    t.prism("matt", circ(.25, 14), 0, .10, DEEP, m @ at(0, .05, 1.86, 0, 90), .015, bot=True)
    t.tube(neon, [(x, -.06, 1.86 + z) for x, z in circ(.25, 14)], .034, m=m, seg=5, closed=True)
    if pose == 2: t.ball(neon, (.10, 0, 2.16), .10, m=m, seg=7, rings=5)
    t.box("matt", .34, .03, .19, CREAM, m @ at(0, -.075, 1.10), .01, bot=True)   # name tag
    t.box("matt", .34, .032, .05, TERRA, m @ at(0, -.077, 1.24), 0, bot=True)
    t.box("matt", .22, .034, .025, DEEP, m @ at(0, -.079, 1.155), 0, bot=True)
    t.box("matt", .5, .34, .06, WOODD, m @ at(0, 0, -.03), .015)


# ============================================================ English: Lighthouse Radio
def s1():
    """am / is / are: seaside promenade, photo booth and three lit figures with name tags."""
    I = Isle("s1"); t = I.t
    A = np.linspace(-14, 194, 27)
    outer = [(2.95 * math.cos(D(a)), -.35 + 2.95 * math.sin(D(a))) for a in A]
    tip = lambda s: [(s * (2.32 + .36 * math.cos(a)), -1.10 - .36 * math.sin(a)) for a in (D(35), D(90), D(145))]
    B = np.linspace(196, -16, 17)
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
    railing(t, [(2.02 * math.cos(D(a)), -.80 + 1.85 * math.sin(D(a)), .5) for a in B[1:-1]], .36, CREAM, 2)
    # photo booth
    b = at(-1.12, 1.50, .56, 8)
    t.box("matt", 1.7, 1.25, .1, TERRAD, b, .02)
    t.box("matt", 1.5, 1.05, 2.0, TEAL, b @ at(0, 0, .1), 0, r=.18)
    for x in (-.66, .62): t.box("matt", .1, .06, 1.9, CREAM, b @ at(x, -.52, .12), .01)
    t.box(WI, .74, .05, 1.62, WHITE, b @ at(-.2, -.515, .2), 0)
    for i in range(5): t.lathe("matt", [(.075, .62), (.06, 1.80)], 6, CORAL if i % 2 else TERRA, b @ at(-.50 + i * .105, -.56))
    t.tube("gloss", [(-.62, -.56, 1.82), (.22, -.56, 1.82)], .025, STEEL, b, 5)
    t.lathe("matt", [(.17, .1), (.17, .16), (.04, .2), (.04, .5), (.17, .54), (.17, .6)], 8, TERRA, b @ at(-.02, -.62, .0))
    for k in range(4):   # strip of pictures
        t.box("matt", .3, .04, .34, CREAM, b @ at(.40, -.53, .45 + k * .36), .01, bot=True)
        t.box("matt", .23, .045, .25, (DEEP, PETROL, TERRAD, VIOLET)[k], b @ at(.40, -.532, .50 + k * .36), 0, bot=True)
        t.ball("matt", (.40, -.56, .66 + k * .36), .055, PLASTER, b, 6, 4)
        t.box("matt", .13, .05, .06, PLASTER, b @ at(.40, -.535, .50 + k * .36), 0, bot=True)
    t.prism("matt", rect(1.72, 1.25, .25, 3), 2.1, 2.24, CREAM, b, .03, bot=True)
    t.tube(TQ, [(x, y, 2.08) for x, y in rect(1.62, 1.15, .22, 2)], .028, m=b, seg=5, closed=True)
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
    agave(t, at(2.42, -.75, .48), .42)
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
    t.prism("matt", rect(.92, .95, .3, 4), 0, .24, col, m @ at(0, .45, .68, 0, 83), .06, bot=True)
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
    land(t, np.array(circ(2.85, 40)), GO, lin("#dcae88"), lin("#a87468"), ROCK, 13, j=.02)
    t.prism("matt", circ(2.30, 36), .5, .64, TERRAD, ch=.02, top=WOODD * 1.3)
    t.tube(OR, [(x, y, .60) for x, y in circ(2.32, 36)], .028, seg=5, closed=True)
    t.prism("matt", circ(1.95, 32), .64, .78, TEAL, ch=.02, top=PETROL * 1.2)
    t.prism("matt", circ(1.15, 24), .78, .79, TERRA, at(0, -.05), 0, top=CORAL)
    t.prism("matt", circ(.95, 24), .79, .797, TERRA, at(0, -.05), 0, top=TERRA)
    # pleated curtain, higher in the middle
    n = 44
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
    rim = [(2.02 * math.cos(D(8 + 164 * i / 22)), 2.02 * math.sin(D(8 + 164 * i / 22)), 2.07 + 1.15 * math.sin(D(8 + 164 * i / 22)) ** 3) for i in range(23)]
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
            t.prism(WI, circ(.115, 8), .2, .215, WHITE, m @ at(0, 0, .08, 0, -40), 0)
    t.lathe("matt", [(.18, 0), (.05, .05), (.05, .42), (.32, .46), (.32, .51)], 12, CREAM, at(0, .25, .79))
    for x, c in ((-.13, OR), (.13, TQ)):
        t.lathe("matt", [(.05, 0), (.06, .12)], 7, CORAL if x < 0 else MINT, at(x, .22, 1.30))
    # speech bubbles above the seats
    for name, x, s, mat, ch in (("bob.question", -1.12, 1, OR, "?"), ("bob.answer", 1.12, -1, TQ, "v")):
        b = I.part(name, at(x, .35, 3.72 if x < 0 else 3.95, 0))
        bubble(b, Matrix(), 1.75, 1.25, mat, tail=.42, side=s)
        sign(b, WI if ch == "v" else GO, ch, at(0, -.12, -.42, s=.85), .075)
    agave(t, at(-2.5, -.55, .48), .42); bush(t, at(2.52, -.5, .45), .26)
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
    slab(t, rect(6.3, 3.0, 1.45, 8), OR)
    def belt(x0, x1, z, m=Matrix()):
        L = x1 - x0
        P = [(x + (x0 + x1) / 2, zz + z - .17) for x, zz in rect(L, .34, .169, 4)]
        t.prism("matt", P, 0, 1.05, NIGHT, at(0, .475, 0, 0, 90), 0, bot=True)
        t.prism("gloss", offset(P, -.07), 0, 1.13, SLATEL, at(0, .515, 0, 0, 90), 0, bot=True)
        for i in range(int(L / .42)):
            t.prism("gold", circ(.07, 8), 0, 1.17, GOLD, at(x0 + .26 + i * .42, .535, z - .17, 0, 90), 0)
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
        t.tube("gloss", spline([(x, .72, 1.0), (x, 1.02, 1.3), (x, 1.02, h - .5), (x, 1.02, h)], 3), .11, STEEL, b, 8)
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
    crystal(t, at(1.95, -1.05, .5), .5, TEAL)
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
        t.prism("gloss", circ(r, 18), 0, .26, col, m @ at(0, .13, 0, 0, 90), .05, bot=True)
        t.tube(ring, [(u, -.145, v) for u, v in circ(r - .035, 18)], .042, m=m, seg=5, closed=True)
        sign(t, WI, ch, m @ at(0, -.15, -r * k / 2, s=r * k), .10, 5, 1.7)
    # trunk and branches; every fork joins two numbers
    trunk = spline([(0, .06, .98), (.03, .06, 1.6), (0, .06, 2.45)], 4)
    t.tube("gloss", trunk, [.26, .22, .20, .18, .17, .16, .15, .15, .15], VIOLET, None, 8)
    for x in (-.17, .17): t.tube(TQ, [(p[0] + x * (1.35 - .45 * i / 8), -.1, p[2]) for i, p in enumerate(trunk)], .034, seg=5)
    for s in (1, -1):
        t.tube(TQ, spline([(s * .2, .05, 2.62), (s * .85, .05, 2.75), (s * 1.38, .05, 3.35)], 4), .055)
        for q in (1, -1):
            t.tube(GO, spline([(s * 1.42 + q * .1, .05, 3.6), (s * 1.42 + q * .38, .05, 3.95), (s * 1.42 + q * .62, .05, 4.5)], 3), .05)
    for s in (1, -1):   # roots
        t.tube("gloss", spline([(s * .1, 0, 1.3), (s * .4, -.1, 1.08), (s * .8, -.2, 1.02)], 3), [.12] * 4 + [.1, .06, .04], VIOLET, None, 6)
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
        l = bpy.data.lights.new("s", "SUN"); l.energy, l.color = p, lin(c)
        o = bpy.data.objects.new("s", l); sc.collection.objects.link(o)
        o.rotation_euler = Vector(d).to_track_quat("-Z", "Y").to_euler()
    bpy.ops.mesh.primitive_plane_add(size=60)
    sea = bpy.context.object
    m = bpy.data.materials.new("sea"); m.use_nodes = True
    b = next(q for q in m.node_tree.nodes if q.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (*lin("#101a4a"), 1), .35
    sea.data.materials.append(m)
    c = bpy.data.cameras.new("c"); c.type, c.ortho_scale, c.clip_end = "ORTHO", 7.6, 200
    cam = bpy.data.objects.new("c", c); sc.collection.objects.link(cam); sc.camera = cam
    dirn = Vector((math.sin(D(yaw)) * math.cos(D(19)), -math.cos(D(yaw)) * math.cos(D(19)), math.sin(D(19))))
    cam.location = Vector((0, 0, 2.15)) + dirn * 40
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
           "[p]tile=%dx%d[x];[q]scale=120:-2:flags=area,tile=%dx%d,pad=%d:ih+24:(ow-iw)/2:12:color=0x0b1030[y];[x][y]vstack" % (cols, rows, per, small, W0))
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
