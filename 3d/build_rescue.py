# blender -b --factory-startup -P 3d/build_rescue.py && node 3d/pack_models.mjs
# Z up, bow towards -Y, waterline z = 0. The stage mirrors the model, so no lettering.
import os, sys, math

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import bpy
import numpy as np
from mathutils import Matrix, Vector
from build_world import *

OUT = os.path.join(HERE, "models", "rescue.glb")
YELLOW, YELLOWD, RED, REDD, WHITEC = map(lin, ("#ffd21f", "#e79a12", "#ee2b34", "#a5172c", "#fff6e6"))
FEATHER, FEATHERD, BEAK, BEAKD, POUCH = map(lin, ("#f4ecff", "#a99bd8", "#ff9a2e", "#c8551c", "#ffb861"))
FUR, FURD, BELLY, NOSE = map(lin, ("#7f6a9c", "#4b3b70", "#d9bfd2", "#1a1230"))
BLOND, BLONDL, BLONDD = map(lin, ("#f0a63a", "#ffe08a", "#a85a22"))
MAT = "gloss"
STAND = at(0, 0.42, 0.36, -46, s=1.14)


def local(p):
    """Point of the boat in the space of the figure."""
    return tuple(STAND.inverted() @ Vector(p))


def boat():
    t = Template("rescue.boat")
    st = np.linspace(0, 1, 10)  # 0 stern, 1 bow
    Y = lambda u: 1.55 - 3.35 * u
    hw = lambda u: 0.66 * (1 - max(0, (u - 0.38) / 0.62) ** 2.2) + 0.012
    dk = lambda u: 0.52 + 0.26 * u**2.4
    keel = lambda u: -0.16 + 0.62 * max(0, (u - 0.5) / 0.5) ** 2
    at_h = lambda u, a, b: (hw(u) * a, Y(u), keel(u) + (dk(u) - keel(u)) * b)
    # Keel, waterline, red stripe with a white line above it, yellow side, rim
    levels = ((0, 0), (0.76, 0.28), (0.92, 0.46), (0.965, 0.66), (0.98, 0.73), (1, 1))
    L = [np.array([at_h(u, a, b) for u in st]) for a, b in levels]
    for s in (1, -1):
        for q, c in enumerate((WHITEC, YELLOW, RED, WHITEC, YELLOW)):
            a, b = L[q] * (s, 1, 1), L[q + 1] * (s, 1, 1)
            t.rings(MAT, [b, a] if s > 0 else [a, b], [c] * 2, top=False, closed=False)
    back = [r[0] for r in L]
    t.add(MAT, back + [p * (-1, 1, 1) for p in back[1:][::-1]], [tuple(range(11))[::-1]], YELLOW)
    # Deck: a sunken cockpit at the stern, red stripes over the bow
    E, n = L[-1], len(st)
    quad = lambda P, c, flip=False: t.add(MAT, P, [(3, 2, 1, 0) if flip else (0, 1, 2, 3)], c)
    lift = np.array([0, 0, 0.012])
    for i in range(6, n - 1):
        a, b = E[i], E[i + 1]
        quad([a * (-1, 1, 1), a, b, b * (-1, 1, 1)], YELLOW, True)
        for s in (1, -1):
            quad(
                [
                    a * (s * 0.52, 1, 1) + lift,
                    a * (s * 0.22, 1, 1) + lift,
                    b * (s * 0.22, 1, 1) + lift,
                    b * (s * 0.52, 1, 1) + lift,
                ],
                RED,
                s < 0,
            )
    k, floor = np.array([0.84, 1, 1]), 0.36
    for s in (1, -1):
        S = E * (s, 1, 1)
        for i in range(6):
            a, b = S[i] * k, S[i + 1] * k
            quad([S[i], S[i + 1], b, a], WHITEC, s > 0)
            quad([a, b, (b[0], b[1], floor), (a[0], a[1], floor)], YELLOWD, s > 0)
    x = [E[i][0] * 0.84 for i in range(7)]
    t.add(
        MAT,
        [(-x[i], Y(st[i]), floor) for i in range(7)] + [(x[i], Y(st[i]), floor) for i in range(6, -1, -1)],
        [tuple(range(14))],
        DEEP,
    )
    quad(
        [(-x[6], Y(st[6]), floor), (x[6], Y(st[6]), floor), (x[6], Y(st[6]), E[6][2]), (-x[6], Y(st[6]), E[6][2])],
        YELLOWD,
        True,
    )
    quad([(-x[0], Y(0), floor), (x[0], Y(0), floor), (x[0], Y(0), E[0][2]), (-x[0], Y(0), E[0][2])], YELLOWD)
    # Console with wheel and windscreen in front of the lifeguard
    t.box(MAT, 0.52, 0.3, 0.5, YELLOW, at(0, -0.2, floor), 0.05)
    V = [(-0.27, -0.3, 0.84), (0.27, -0.3, 0.84), (0.22, -0.17, 1.12), (-0.22, -0.17, 1.12)]
    t.add(MAT, V + V, [(0, 1, 2, 3), (7, 6, 5, 4)], lin("#5fd6ee"))
    t.tube(MAT, [V[0], V[3], V[2], V[1]], 0.02, WHITEC, seg=4)
    t.tube(
        MAT,
        [
            (0.15 * math.cos(a), 0.02 - 0.06 * math.sin(a), 0.93 + 0.14 * math.sin(a))
            for a in np.linspace(0, TAU, 11)[:-1]
        ],
        0.022,
        INK,
        seg=4,
        closed=True,
    )
    # Outboard motor
    t.box(MAT, 0.34, 0.32, 0.42, RED, at(0, 1.68, 0.34), 0.08, bot=True)
    t.box(MAT, 0.36, 0.34, 0.06, WHITEC, at(0, 1.68, 0.5), 0)
    t.box(MAT, 0.14, 0.16, 0.5, INK, at(0, 1.7, -0.14), 0)
    # Lifebuoy on the visible side
    ring = [(-0.69, 1.02 + 0.2 * math.cos(a), 0.47 + 0.2 * math.sin(a)) for a in np.linspace(0, TAU, 13)[:-1]]
    t.tube(MAT, ring, 0.062, WHITEC, seg=6, closed=True)
    for i in (0, 3, 6, 9):
        t.tube(MAT, [ring[i], ring[(i + 1) % 12]], 0.072, RED, seg=6)
    # Neon: a line along each side and a bow over the stern
    for s in (1, -1):
        t.tube(TQ, [at_h(u, s * 1.0, 0.6) for u in st[:-1]], 0.02, seg=4)
    t.tube(MAT, [(-0.5, 1.32, 0.5), (-0.46, 1.36, 1.02), (0.46, 1.36, 1.02), (0.5, 1.32, 0.5)], 0.035, WHITEC, seg=5)
    t.tube(PI, [(-0.36, 1.36, 1.09), (0.36, 1.36, 1.09)], 0.04, seg=5)
    t.done(30)


def trunks(t, z0, z1, rx, ry, y=0.0, flare=1.05):
    ring = lambda k, z: [(x * rx * k, y + v * ry * k, z) for x, v in circ(1, 12)]
    zb = z1 - 0.055
    t.rings(
        MAT,
        [ring(flare, z0), ring(flare * 1.01, (z0 + zb) / 2), ring(1.0, zb), ring(1.01, zb), ring(1.0, z1)],
        [REDD, RED, RED, WHITEC, WHITEC],
        STAND,
        bot=True,
    )


def can(t, m):
    t.lathe(MAT, [(0, -0.36), (0.085, -0.3), (0.115, -0.12), (0.115, 0.12), (0.085, 0.3), (0, 0.36)], 8, RED, m)
    t.tube(MAT, [(-0.1, 0, -0.17), (-0.17, 0, -0.12), (-0.17, 0, 0.12), (-0.1, 0, 0.17)], 0.024, WHITEC, m, seg=4)


def shades(t, m, r=0.105, gap=0.115, turn=24):
    for s in (1, -1):
        q = m @ at(s * gap, 0, 0, s * turn, 90)
        P = [
            (r * 1.12 * x, r * 0.92 * v)
            for x, v in (
                (-1, 0.55),
                (-0.75, 0.95),
                (0.75, 0.95),
                (1, 0.55),
                (0.8, -0.55),
                (0.35, -1),
                (-0.35, -1),
                (-0.8, -0.55),
            )
        ]
        P = P[::-1]
        t.prism(MAT, P, -0.03, 0.035, INK, q, 0.012)
        t.add(
            MAT,
            [(P[i][0] * 0.8, P[i][1] * 0.8, 0.038) for i in range(8)],
            [tuple(range(8))],
            np.array([mix(lin("#ff5fa0"), lin("#28307c"), 0.5 + 0.6 * P[i][1] / r) for i in range(8)]),
            q,
        )
        t.tube(MAT, [(s * (gap + 0.1), 0.0, 0.03), (s * (gap + 0.115), 0.14, 0.035)], 0.016, INK, m, seg=4)
    t.box(MAT, 0.09, 0.04, 0.03, INK, m @ at(0, -0.02, 0.03), 0, bot=True)


def hair(name, m, roots):
    """roots: [(start, rise, sweep, radius, colour)]"""
    t = Template(name)
    wind = (m.inverted().to_3x3() @ Vector((0, 1, 0))).normalized()
    for (x, y, z), rise, sweep, r, c in roots:
        a = np.array((x, y, z), float)
        w = np.array(wind)
        P = [
            a,
            a + w * sweep * 0.12 + (0, 0, rise * 0.8),
            a + w * sweep * 0.42 + (0, 0, rise * 1.12),
            a + w * sweep * 0.76 + (0, 0, rise * 0.86),
            a + w * sweep + (0, 0, rise * 0.98),
        ]
        t.tube(MAT, P, [r * 0.8, r * 1.12, r, r * 0.62, r * 0.1], c, m, seg=6)
    t.done(60)


def pelican():
    t = Template("rescue.pelican")
    wheel, side = local((-0.1, 0.06, 0.98)), local((-0.36, 0.62, 0.86))
    head = np.array((0, -0.03, 1.33))

    def body(p):
        d = smin(ell(p, (0, 0.03, 0.56), (0.27, 0.25, 0.33)), ell(p, (0, -0.06, 0.7), (0.235, 0.22, 0.23)), 0.12)
        d = smin(d, cap(p, (0, 0.04, 0.84), (0, 0.05, 1.1), 0.125, 0.1), 0.12)
        d = smin(d, cap(p, (0, 0.05, 1.1), head, 0.1, 0.185), 0.08)
        return smin(d, cap(p, (0, 0.22, 0.42), (0, 0.42, 0.5), 0.1, 0.04), 0.1)  # tail

    t.sdf(
        MAT,
        body,
        (-0.45, -0.45, 0.15),
        (0.45, 0.55, 1.6),
        0.05,
        lambda v: mix(FEATHERD, FEATHER, np.clip((v[:, 2] - 0.3) / 0.5, 0, 1)),
        0.27,
        STAND,
    )
    # Wings: one at the wheel, one holds the buoy
    for sh, el, ha in (((0.13, 0, 0.84), (0.4, -0.12, 0.6), wheel), ((-0.13, 0.02, 0.84), (-0.4, 0.06, 0.62), side)):
        P = spline([sh, el, ha], 2)
        t.tube(MAT, P, np.linspace(0.105, 0.05, len(P)).tolist(), FEATHER, STAND, seg=6)
    can(t, STAND @ at(*side, 0, 0, 12))
    trunks(t, 0.25, 0.53, 0.3, 0.28, 0.03)
    for s in (1, -1):
        t.tube(MAT, [(s * 0.12, 0.02, 0.28), (s * 0.13, 0.0, 0.04)], 0.035, BEAK, STAND, seg=5)
        t.add(
            MAT,
            [
                (s * 0.13, 0.06, 0.05),
                (s * 0.13 - 0.1, -0.2, 0.02),
                (s * 0.13, -0.24, 0.02),
                (s * 0.13 + 0.1, -0.2, 0.02),
            ],
            [(0, 1, 2), (0, 2, 3)],
            BEAK,
            STAND,
        )
    # Long beak with the pouch below it. The head looks a little towards the bow, so that both are seen from the side
    face = STAND @ at(0, -0.03, 0, 34) @ at(0, 0.03, 0)
    oval = lambda y, z, a, b: [(a * x, y, z + b * v) for x, v in circ(1, 8)]
    t.rings(
        MAT,
        [
            oval(-0.15, 1.33, 0.1, 0.06),
            oval(-0.38, 1.31, 0.085, 0.042),
            oval(-0.7, 1.275, 0.075, 0.03),
            oval(-0.88, 1.25, 0.045, 0.026),
            oval(-0.93, 1.2, 0.014, 0.014),
        ],
        [BEAKD, BEAK, BEAK, BEAK, RED],
        face,
    )
    sack = lambda y, z0, z1, a: [(a * x, y, (z0 + z1) / 2 + (z1 - z0) / 2 * v) for x, v in circ(1, 8)]
    t.rings(
        MAT,
        [
            sack(-0.1, 1.02, 1.3, 0.07),
            sack(-0.24, 0.93, 1.29, 0.1),
            sack(-0.42, 0.97, 1.29, 0.095),
            sack(-0.62, 1.1, 1.27, 0.07),
            sack(-0.84, 1.22, 1.25, 0.03),
        ],
        [POUCH, POUCH, POUCH, POUCH, BEAK],
        face,
    )
    shades(t, face @ at(0, -0.165, 1.405, 0, 8))
    t.done(50)
    hair(
        "rescue.pelican.hair",
        face,
        [
            ((0, -0.12, 1.44), 0.2, 0.5, 0.1, BLONDL),
            ((0.1, -0.07, 1.42), 0.15, 0.5, 0.095, BLOND),
            ((-0.1, -0.07, 1.42), 0.15, 0.52, 0.095, BLOND),
            ((0.04, 0.03, 1.44), 0.15, 0.56, 0.1, BLONDL),
            ((0.12, 0.06, 1.34), 0.06, 0.5, 0.085, BLONDD),
            ((-0.1, 0.07, 1.35), 0.04, 0.54, 0.09, BLOND),
            ((0, 0.13, 1.26), 0.0, 0.46, 0.085, BLONDD),
        ],
    )


def sealion():
    t = Template("rescue.sealion")
    wheel, side = local((-0.1, 0.06, 0.98)), local((-0.38, 0.64, 0.84))
    head = np.array((0, -0.06, 1.24))

    def body(p):
        d = smin(ell(p, (0, 0.04, 0.5), (0.3, 0.28, 0.36)), ell(p, (0, 0.0, 0.78), (0.27, 0.235, 0.28)), 0.14)
        d = smin(d, cap(p, (0, 0.02, 0.9), head, 0.185, 0.2), 0.1)
        d = smin(d, ell(p, (0, -0.26, 1.175), (0.125, 0.12, 0.09)), 0.07)  # muzzle
        return smin(d, cap(p, (0, 0.2, 0.2), (0, 0.5, 0.12), 0.13, 0.06), 0.12)

    col = lambda v: mix(
        mix(FURD, FUR, np.clip((v[:, 2] - 0.2) / 0.7, 0, 1)),
        BELLY,
        sstep(-v[:, 1] - 0.55 * np.abs(v[:, 0]), 0.08, 0.16) * sstep(v[:, 2], 0.3, 0.5),
    )
    t.sdf(MAT, body, (-0.45, -0.5, 0.02), (0.45, 0.65, 1.55), 0.05, col, 0.2, STAND)
    for sh, el, ha in (((0.14, 0, 0.88), (0.43, -0.12, 0.62), wheel), ((-0.14, 0.02, 0.88), (-0.44, 0.06, 0.66), side)):
        P = spline([sh, el, ha], 2)
        t.tube(MAT, P, np.linspace(0.1, 0.055, len(P)).tolist(), FUR, STAND, seg=6)
    can(t, STAND @ at(*side, 0, 0, 12))
    trunks(t, 0.2, 0.52, 0.325, 0.305, 0.04)
    for s in (1, -1):  # tail flippers instead of feet
        t.add(
            MAT,
            [
                (s * 0.06, 0.06, 0.06),
                (s * 0.1, -0.26, 0.02),
                (s * 0.22, -0.34, 0.02),
                (s * 0.32, -0.2, 0.02),
                (s * 0.24, 0.06, 0.05),
            ],
            [(0, 1, 2, 3, 4)[::s]],
            FUR,
            STAND,
        )
        t.ball(MAT, (s * 0.19, 0.0, 1.24), (0.03, 0.05, 0.045), FURD, STAND, 5, 4)
        for k in (0, 1):  # whiskers
            z = 1.17 - 0.04 * k
            t.tube(MAT, [(s * 0.1, -0.33, z), (s * 0.27, -0.37, z + 0.035 - 0.06 * k)], 0.008, WHITEC, STAND, seg=3)
    t.ball(MAT, (0, -0.385, 1.215), (0.05, 0.035, 0.036), NOSE, STAND, 7, 5)
    # A broad grin
    t.tube(
        MAT,
        [(0.085 * x, -0.375 + 0.05 * x * x, 1.135 + 0.035 * x * x) for x in (-1, -0.5, 0, 0.5, 1)],
        0.014,
        NOSE,
        STAND,
        seg=4,
    )
    shades(t, STAND @ at(0, -0.235, 1.325, 0, 6))
    t.done(50)
    hair(
        "rescue.sealion.hair",
        STAND,
        [
            ((0, -0.16, 1.38), 0.22, 0.52, 0.105, BLONDL),
            ((0.11, -0.1, 1.36), 0.17, 0.5, 0.1, BLOND),
            ((-0.11, -0.1, 1.36), 0.17, 0.54, 0.1, BLOND),
            ((0.03, 0.0, 1.4), 0.16, 0.58, 0.105, BLONDL),
            ((0.15, 0.03, 1.28), 0.06, 0.5, 0.09, BLONDD),
            ((-0.13, 0.04, 1.3), 0.05, 0.56, 0.095, BLOND),
            ((0, 0.13, 1.2), 0.0, 0.46, 0.09, BLONDD),
        ],
    )


def main():
    reset()
    make_materials()
    for fn in (boat, pelican, sealion):
        fn()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    export(OUT)
    strip_generator(OUT)
    for o in sorted(bpy.data.objects, key=lambda o: o.name):
        print("RESCUE %-22s %5d triangles" % (o.name, sum(len(p.vertices) - 2 for p in o.data.polygons)))
    print("RESCUE", os.path.getsize(OUT) // 1024, "kB")


if __name__ == "__main__":
    main()
