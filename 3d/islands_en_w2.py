# Islands en2s1 to en2s12 and the finale of the second English world, built from the kit in build_islands.py.
# Built and exported by build_islands.py; same axes, budget and naming rules.
from build_islands import *

RED, REDD = lin("#d93a3a"), lin("#8f2438")
CORK, PAPER = lin("#b57a4e"), lin("#fff3dc")
SHORE, SHORED = lin("#dcae88"), lin("#a87468")

# small letter on the grid of SIGNS
SIGNS["a"] = [[(0.29 + 0.25 * math.cos(TAU * i / 10), 0.30 + 0.30 * math.sin(TAU * i / 10)) for i in range(11)]]
SIGNS["a"] += [[(0.55, 0.62), (0.55, 0)]]


def thick(t, ch, m, r, col, line=None, mat="gloss"):
    """Solid glyph on the grid of sign(), with an optional light line on its front."""
    for s in SIGNS[ch]:
        if isinstance(s, tuple):
            t.ball(mat, (s[0] - 0.31, 0, s[1]), r * 1.25, col, m)
        else:
            t.tube(mat, [(x - 0.31, 0, z) for x, z in s], r, col, m, 7)
    if line:
        sign(t, line, ch, m @ at(0, -r), r * 0.36, dot=1.5)


def disc(t, mat, r, d, m, col=WHITE, n=12):
    """Round plate facing the front, its back at y = 0."""
    t.prism(mat, circ(r, n), 0, d, col, m @ at(0, 0, 0, 0, 90), 0)


def coin(t, m, r=0.16):
    t.lathe("gold", [(r, 0), (r, r * 0.35)], 8, GOLD, m)


def arc_xz(r, a0, a1, n):
    A = [D(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    return [(r * math.cos(a), r * math.sin(a)) for a in A]


def star(r, k=0.42, n=5):
    """Outline of a star in (x, z), one point up."""
    q = [(r * (k if i % 2 else 1), math.pi / 2 + math.pi * i / n) for i in range(2 * n)]
    return [(a * math.cos(b), a * math.sin(b)) for a, b in q]


# ============================================================ English: second world
def en2s1():
    """Notice board under a small roof, and a crate full of vegetables."""
    I = Isle("en2s1")
    t = I.t
    land(t, blob(0, 0.2, 2.95, 2.05, 18, 61, 0.05), OR, SHORE, SHORED, ROCK, 61)
    b = at(-0.75, 0.85, 0.5, 4)
    for x in (-1.75, 1.75):
        t.box("matt", 0.2, 0.2, 3.75, WOODD, b @ at(x, 0.05), 0)
    t.box("matt", 3.5, 0.14, 2.55, CORK, b @ at(0, 0, 0.95), 0, bot=True)
    for z in (0.88, 3.4):
        t.box("matt", 3.75, 0.24, 0.17, WOOD, b @ at(0, -0.02, z), 0, bot=True)
    for s in (1, -1):  # roof
        t.box("matt", 2.3, 0.95, 0.13, TEAL * (1, 0.8)[s > 0], b @ at(s * 1.05, 0, 3.98, 0, 0, s * 20), 0.03, bot=True)
    t.box("matt", 0.2, 1.0, 0.2, PETROL, b @ at(0, 0, 4.3), 0, bot=True)
    frame(t, TQ, 3.3, 2.3, b @ at(0, -0.09, 1.08), 0.035)
    notes = (
        (-1.13, 2.32, 0.78, 0.82, PAPER, -5),
        (-0.12, 2.42, 0.92, 0.70, GOLD, 4),
        (0.98, 2.22, 0.78, 0.96, MINT, -3),
        (-1.08, 1.28, 0.86, 0.80, CORAL, 5),
        (-0.05, 1.30, 0.74, 0.92, PAPER, -4),
        (0.98, 1.28, 0.86, 0.72, FL, 6),
    )
    for i, (x, z, w, h, c, a) in enumerate(notes):
        n = b @ at(x, -0.10, z, 0, 0, a)
        t.box("matt", w, 0.03, h, c, n, 0, bot=True)
        for k in range(3):
            q = n @ at((0, 0, -w * 0.14)[k], -0.025, h * (0.56 - 0.18 * k))
            pane(t, "matt", w * (0.68, 0.68, 0.4)[k], 0.055, q, DEEP)
        t.ball((RE, TQ, OR)[i % 3], (0, -0.05, h - 0.09), 0.07, m=n)
    # crate, tilted towards the front
    c = at(1.92, -0.55, 0.62, -10, 14)
    t.box("matt", 1.75, 1.15, 0.12, WOODD, c, 0, bot=True)
    for z in (0.1, 0.38):
        for y in (-0.55, 0.55):
            t.box("matt", 1.8, 0.07, 0.23, BLOND, c @ at(0, y, z), 0, bot=True)
        for x in (-0.87, 0.87):
            t.box("matt", 0.07, 1.1, 0.23, BLOND * 0.85, c @ at(x, 0, z), 0, bot=True)
    t.box("matt", 1.7, 1.05, 0.3, NIGHT, c @ at(0, 0, 0.1), 0)
    t.box("matt", 0.5, 0.5, 0.3, STONED, at(1.92, -0.05, 0.45, -10), 0)
    t.ball("matt", (-0.45, 0.2, 0.68), 0.40, lambda a: mix(lin("#b8ec8c"), LEAF, a / 120), c)  # cabbage
    for x, y in ((-0.62, -0.32), (-0.24, -0.36)):
        t.ball("gloss", (x, y, 0.56), 0.21, RED, c)
        t.lathe("matt", [(0.09, 0.74), (0.001, 0.85)], 5, LEAFD, c @ at(x, y))
    t.ball("gloss", (0.62, 0.22, 0.62), (0.22, 0.24, 0.42), lin("#7a3b9c"), c @ at(0, 0, 0, 0, 0, 8))  # aubergine
    for i, x in enumerate((0.12, 0.40, 0.68)):  # carrots
        q = c @ at(x, -0.28 + 0.1 * (i == 1), 0.42, 0, -8, (i - 1) * 9)
        t.lathe("matt", [(0.05, 0), (0.15, 0.55), (0.10, 0.66)], 6, ORANGE, q)
        for a in (-20, 20):
            t.add("leaf", [(-0.05, 0, 0.62), (0.05, 0, 0.62), (a * 0.012, 0, 1.05)], [(0, 1, 2)], LEAF, q)
    palm(t, at(2.3, 1.3, 0.45, 20), 3.3, 0.35, 7, 61, 1.15)
    agave(t, at(-2.55, -0.35, 0.48), 0.4)
    return I


def en2s2():
    """Canteen table with trays under a huge red umbrella; it rains around it."""
    I = Isle("en2s2")
    t = I.t
    quay(t, rect(5.7, 4.0, 1.2, 3), TQ, lin("#d8b196"), STONED)
    # umbrella: eight curved panels with a scalloped edge
    H, R, n = 5.1, 2.75, 8
    t.tube("matt", [(0, 0.35, 0.5), (0, 0.35, H + 0.05)], 0.09, CREAM)
    prof = ((0.38, 0.10), (0.74, 0.50), (1.0, 1.12))
    u = at(0, 0.35, H)
    p = lambda q, a, z: (q * R * math.cos(a), q * R * 0.86 * math.sin(a), -z)
    for k in range(n):
        a0, a1 = TAU * (k + 0.5) / n, TAU * (k + 1.5) / n
        V = [(0, 0, 0)] + [p(q, a, z) for q, z in prof for a in (a0, a1)] + [p(0.93, (a0 + a1) / 2, 1.0)]
        c = np.array([1.0, 0.95, 0.95, 0.85, 0.85, 0.7, 0.7, 0.75])[:, None] * (RED if k % 2 else lin("#ee5a4a"))
        t.add("leaf", V, [(0, 1, 2), (1, 3, 4, 2), (3, 5, 7), (3, 7, 4), (7, 6, 4)], c, u)
        t.tube(OR, [p(1.0, a0, 1.13), p(0.93, (a0 + a1) / 2, 1.0), p(1.0, a1, 1.13)], 0.04, m=u)
        t.tube("matt", [p(0.05, a0, 0.75), p(0.72, a0, 0.52)], 0.025, STEEL, u)
    t.lathe("gold", [(0.12, -0.06), (0.05, 0.12), (0.001, 0.42)], 6, GOLD, u)
    # table and benches
    b = at(0, 0.3, 0.5)
    t.box("matt", 3.9, 1.25, 0.13, BLOND, b @ at(0, 0, 0.98), 0.03, bot=True)
    for x in (-1.5, 1.5):
        t.box("matt", 0.14, 1.0, 1.0, WOODD, b @ at(x, 0), 0)
    for y in (-1.05, 1.05):
        t.box("matt", 3.7, 0.42, 0.10, TEAL, b @ at(0, y, 0.5), 0, bot=True)
        for x in (-1.4, 1.4):
            t.box("matt", 0.12, 0.34, 0.5, WOODD, b @ at(x, y), 0)
    for i, x in enumerate((-1.2, 0.62, 1.42)):  # trays with a plate, food and a cup
        q = b @ at(x, -0.18, 1.11, (4, -5, 3)[i])
        t.box("matt", 0.74 if i else 1.15, 0.62, 0.05, (CORAL, MINT, GOLD)[i], q, 0)
        t.lathe("gloss", [(0.14, 0.05), (0.26, 0.10)], 9, CREAM, q @ at(-0.1, 0))
        t.ball("matt", (-0.1, 0, 0.12), (0.17, 0.17, 0.13), (LEAF, ORANGE, RED)[i], q)
        t.lathe("matt", [(0.07, 0.05), (0.09, 0.27)], 6, (TEAL, TERRA, PETROL)[i], q @ at(0.25 if i else 0.4, 0.12))
    t.lathe("gloss", [(0.25, 0), (0.28, 0.4), (0.2, 0.46)], 9, STEEL, b @ at(-0.32, 0.25, 1.11))  # soup pot
    r = I.part("bob.rain", at(0, 0, 3.2))
    left, right = ((-2.95, 0, 0.3), (-2.75, -0.6, -0.7), (-3.05, 0.5, -1.6)), ((2.95, 0.2, 0.1), (2.75, -0.6, -1.0))
    for q in (*left, *right, (3.05, 0.4, -1.8)):
        r.lathe(CY, [(0.001, -0.14), (0.085, 0), (0.001, 0.26)], 5, WHITE, at(*q))
    for s in (1, -1):
        bush(t, at(s * 2.3, 1.45, 0.5), 0.32)
    return I


def en2s3():
    """Sports ground: basketball hoop on a court and a drum kit."""
    I = Isle("en2s3")
    t = I.t
    P = [(-3.1, -1.4), (-2.4, -2.0), (2.4, -2.0), (3.1, -1.4), (3.1, 1.5), (2.4, 2.1), (-2.4, 2.1), (-3.1, 1.5)]
    quay(t, P, GO, TERRA, STONED)
    for q in (rect(5.0, 3.3, 0.5, 1), [(-1.55 + x, -0.35 + y) for x, y in circ(1.0, 14)]):  # court lines
        O = offset(q, 0.07)
        for i in range(len(q)):
            k = (i + 1) % len(q)
            t.add("matt", [(*O[i], 0.507), (*O[k], 0.507), (*q[k], 0.507), (*q[i], 0.507)], [(0, 1, 2, 3)], CREAM)
    # hoop
    b = at(-1.55, 1.0, 0.5)
    t.box("matt", 0.9, 0.8, 0.28, NIGHT, b @ at(0, 0.35), 0.03)
    t.tube("matt", [(0, 0.45, 0.2), (0, 0.45, 3.1), (0, 0.05, 3.6)], 0.11, TEAL, b)
    t.box("gloss", 2.5, 0.12, 1.65, CREAM, b @ at(0, 0, 3.0), 0.03, bot=True)
    frame(t, TQ, 2.42, 1.57, b @ at(0, -0.09, 3.04), 0.05)
    frame(t, OR, 0.85, 0.62, b @ at(0, -0.09, 3.32), 0.035)
    ring = [(x, y - 0.68, 3.22) for x, y in circ(0.52, 10)]
    t.tube(OR, ring, 0.06, m=b, closed=True)
    t.tube("matt", [(0, -0.05, 3.22), (0, -0.2, 3.22)], 0.06, NIGHT, b)
    low = [(x * 0.6, y - 0.68, 2.5) for x, y in circ(0.52, 10, 0.5)]
    for i in range(10):
        for k in (i, i - 1):
            t.tube("matt", [ring[i], low[k]], 0.02, CREAM, b)
    t.tube("matt", low, 0.02, CREAM, b, closed=True)
    g = I.part("bob.ball", at(-0.35, -0.35, 1.75))
    g.ball("matt", (0, 0, 0), 0.42, ORANGE, seg=9, rings=7)
    for m in (Matrix(), at(rx=90), at(ry=90)):
        g.tube("matt", [(x, y, 0) for x, y in circ(0.425, 10)], 0.02, NIGHT, m, closed=True)
    # drum kit
    d = at(1.6, 0.35, 0.5)
    t.lathe("matt", [(1.45, 0), (1.45, 0.07)], 12, PETROL, d)
    k = d @ at(0, -0.15, 0.72, 0, 90)  # bass drum, faces the front
    skin = [(0.6, 0.02, PAPER), (0.001, 0.03, PAPER)]
    t.lathe("gloss", [(0.62, -0.75), (0.66, -0.7), (0.66, 0.0), (0.6, 0.02), *skin], 12, RED, k)
    t.tube(GO, [(x, y, 0.03) for x, y in circ(0.63, 12)], 0.045, m=k, closed=True)
    slats(t, star(0.36), 0, -0.07, "matt", TEAL, 0.03, k @ at(rx=-90))
    drums = ((-0.42, 0.1, 1.45, 0.34, 0.36), (0.42, 0.1, 1.45, 0.34, 0.36), (-0.98, -0.2, 0.75, 0.36, 0.28))
    for x, y, z, r, h in (*drums, (0.98, -0.15, 0.45, 0.42, 0.6)):
        q = d @ at(x, y, z, 0, 10)
        t.lathe("gloss", [(r, 0), (r, h), (r, h, PAPER), (0.001, h + 0.005, PAPER)], 9, RED, q)
        t.tube("matt", [(x, y + 0.05, 0), (x, y + 0.05, z)], 0.035, STEEL, d)
        t.tube("matt", [(u, v, h) for u, v in circ(r, 8)], 0.025, STEEL, q, closed=True)
    for x, z, a in ((-1.12, 2.45, 14), (1.12, 2.65, -14)):  # cymbals
        t.tube("matt", [(x, 0.4, 0), (x, 0.4, z)], 0.035, STEEL, d)
        q = d @ at(x, 0.4, z, 0, 14, a)
        t.lathe("gold", [(0.001, -0.02), (0.58, 0), (0.12, 0.07), (0.001, 0.13)], 10, GOLD, q)
    return I


def en2s4():
    """Question and answer: two huge solid speech bubbles above a pier between two rocks."""
    I = Isle("en2s4")
    t = I.t
    for s in (1, -1):
        land(t, blob(s * 2.3, 0.3, 0.95, 1.15, 10, 70 + s, 0.06), (TQ, OR)[s < 0], SHORE, SHORED, ROCK, 70 + s, h=0.62)
    planks(t, 4.3, 1.35, at(0, 0.15, 0.62), 12, WOOD)
    planks(t, 1.5, 1.5, at(0, -1.2, 0.60), 5, BLOND * 0.9)
    for y in (-0.5, 0.8):
        t.box("matt", 4.2, 0.1, 0.16, WOODD, at(0, y, 0.47), 0, bot=True)
    piles(t, [(-1.0, -0.45), (1.0, -0.45), (-1.0, 0.75), (1.0, 0.75), (-0.68, -1.85), (0.68, -1.85)], 0.85)
    for x in (-1.0, 1.0):
        t.tube("matt", [(x, 0.75, 0.6), (x, 0.75, 1.25)], 0.05, CREAM)
    rope = ((-1.9, 1.2), (-1.0, 1.25), (0, 1.16), (1.0, 1.25), (1.9, 1.2))
    t.tube("matt", [(x, 0.75, z) for x, z in rope], 0.035, CREAM)

    def talk(name, m, w, h, side, col, neon):
        q = I.part(name, m)
        P = bubble_outline(w, h, 0.62, side, 0.42)
        q.prism("gloss", P, 0, 0.42, col, at(0, 0.21, 0, 0, 90), 0.05, bot=True)
        q.tube(neon, [(x, -0.1, z) for x, z in offset(P, 0.05)], 0.06, closed=True)
        return q

    a = talk("bob.question", at(-1.22, 0.55, 4.25), 2.95, 2.2, -1, CORAL, OR)
    thick(a, "?", at(0, -0.30, -0.72, s=1.45), 0.10, PAPER)
    b = talk("bob.answer", at(1.45, 0.05, 2.75), 2.75, 1.65, 1, TEAL, TQ)
    for i, w in enumerate((1.95, 1.95, 1.2)):
        b.box("matt", w, 0.08, 0.17, PAPER, at((w - 1.95) / 2, -0.24, 0.36 - i * 0.40), 0, bot=True)
    lantern(t, at(-2.6, -0.2, 0.6), 1.2)
    agave(t, at(2.6, -0.2, 0.6), 0.45)
    bush(t, at(-2.2, 0.75, 0.6), 0.35)
    return I


def en2s5():
    """Housework: open room with a broom, a bucket and a to-do list."""
    I = Isle("en2s5")
    t = I.t
    quay(t, rect(5.6, 4.1), OR, lin("#d8b196"), STONED)
    planks(t, 5.0, 3.5, at(0, 0.1, 0.48), 9, WOOD)
    wall = lin("#5fa7a8")
    t.box("matt", 5.1, 0.2, 3.1, wall, at(0, 1.85, 0.5), 0, top=CREAM)
    side = [(-1.65, 0.5), (1.95, 0.5), (1.95, 3.6), (0.9, 3.6), (-1.65, 1.4)]  # wall on the left, cut open
    t.add("matt", [(-2.35, y, z) for y, z in side], [(0, 1, 2, 3, 4)], wall * 0.8)
    t.add("matt", [(-2.55, y, z) for y, z in side], [(4, 3, 2, 1, 0)], wall * 0.6)
    edge = [side[0], side[4], side[3], side[2]]
    for (y0, z0), (y1, z1) in zip(edge, edge[1:]):
        V = [(-2.55, y0, z0), (-2.35, y0, z0), (-2.35, y1, z1), (-2.55, y1, z1)]
        t.add("matt", V, [(0, 1, 2, 3)], CREAM)
    t.box("matt", 4.8, 0.06, 0.2, CREAM, at(0.1, 1.73, 0.54), 0)
    # window with the evening sun
    w = at(-1.45, 1.74, 1.85)
    pane(t, WI, 1.05, 1.15, w @ at(0, -0.03))
    frame(t, "matt", 1.12, 1.22, w @ at(0, 0, -0.03), 0.07)
    t.box("matt", 0.06, 0.05, 1.15, CREAM, w @ at(0, -0.05), 0)
    t.box("matt", 1.05, 0.05, 0.06, CREAM, w @ at(0, -0.05, 0.55), 0, bot=True)
    # to-do list
    n = at(0.35, 1.70, 1.25, 0, 0, -3)
    t.box("matt", 1.65, 0.05, 2.35, PAPER, n, 0, bot=True)
    t.box("matt", 1.65, 0.06, 0.34, GOLD, n @ at(0, -0.01, 2.01), 0, bot=True)
    frame(t, TQ, 1.72, 2.42, n @ at(0, 0, -0.035), 0.04)
    t.ball(RE, (0, -0.08, 2.24), 0.1, m=n)
    for i in range(3):
        z = 1.45 - i * 0.58
        t.box("matt", 0.36, 0.03, 0.36, DEEP, n @ at(-0.53, -0.03, z), 0, bot=True)
        pane(t, "matt", 0.27, 0.27, n @ at(-0.53, -0.055, z + 0.045), PAPER)
        pane(t, "matt", (0.85, 0.6, 0.85)[i], 0.11, n @ at((0.2, 0.075, 0.2)[i], -0.035, z + 0.13), DEEP)
        if i < 2:
            sign(t, OR, "v", n @ at(-0.52, -0.10, z + 0.02, s=0.46), 0.10)
    # bucket with suds
    b = at(-1.15, -0.35, 0.55)
    t.lathe("gloss", [(0.50, 0), (0.70, 0.95), (0.75, 1.0), (0.66, 1.0), (0.62, 0.8)], 12, RED, b)
    grip = [(0.71 * x, 0.1 + 0.35 * z, 0.95 + 0.62 * z) for x, z in arc_xz(1, 0, 180, 6)]
    t.tube("matt", grip, 0.04, STEEL, b)
    suds = ((-0.3, -0.15, 0.98, 0.27), (0.12, -0.25, 1.0, 0.25), (0.35, 0.1, 0.98, 0.24), (-0.05, 0.2, 1.08, 0.33))
    for x, y, z, r in suds:
        t.ball("gloss", (x, y, z), r, lin("#d8f4ff"), b)
    # broom leaning against the wall
    q = at(1.95, 0.35, 0.55, 0, -16, 7)
    t.tube("matt", [(0, 0, 1.0), (0, 0, 4.4)], 0.085, BLOND, q)
    t.ball(OR, (0, 0, 4.42), 0.11, m=q)
    t.box("matt", 0.62, 0.3, 0.22, TERRA, q @ at(0, 0, 0.95), 0.03, bot=True)
    for i in range(6):
        u = (i - 2.5) / 2.5
        V = [(u * 0.27 - 0.06, 0.97), (u * 0.27 + 0.06, 0.97), (u * 0.52 + 0.12, 0.02), (u * 0.52 - 0.12, 0.02)]
        V = [(x, s * (0.12 if z > 0.5 else 0.22), z) for s in (-1, 1) for x, z in V]
        F = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 4, 7, 3), (1, 2, 6, 5), (3, 7, 6, 2)]
        t.add("matt", V, F, GOLD * (0.95, 0.7)[i % 2], q)
    t.tube(TQ, [(-0.36, -0.17, 0.78), (0.36, -0.17, 0.78)], 0.04, m=q)
    return I


def en2s6():
    """TV studio: camera with film reels, a light rig and a big screen."""
    I = Isle("en2s6")
    t = I.t
    P = [(-2.95, -1.5), (-2.5, -1.95), (2.95, -1.95), (2.95, 1.5), (2.5, 2.0), (-2.95, 2.0)]
    quay(t, P, TQ, VIOLET * 1.3, STONED)
    # light rig
    for s in (1, -1):
        t.box("matt", 0.7, 0.7, 0.14, NIGHT, at(s * 2.5, 1.2, 0.5), 0)
        for x in (-0.12, 0.12):
            t.tube("matt", [(s * 2.5 + x, 1.2, 0.6), (s * 2.5 + x, 1.2, 4.95)], 0.045, STEEL)
        for i in range(6):
            z = 0.7 + i * 0.7
            t.tube("matt", [(s * 2.5 - 0.12, 1.2, z), (s * 2.5 + 0.12, 1.2, z + 0.7)], 0.025, STEEL)
    for z in (4.7, 4.95):
        t.tube("matt", [(-2.75, 1.2, z), (2.75, 1.2, z)], 0.045, STEEL)
    for i in range(8):
        x, z = -2.4 + i * 0.6, 0.25 * (i % 2)
        t.tube("matt", [(x, 1.2, 4.7 + z), (x + 0.6, 1.2, 4.95 - z)], 0.025, STEEL)
    for x, a in ((-1.75, -17), (0, 0), (1.75, 17)):
        q = at(x, 1.0, 4.55, 0, 55) @ at(ry=a)
        t.lathe("matt", [(0.16, -0.25), (0.24, -0.1), (0.30, 0.35)], 9, NIGHT, q)
        t.prism(WI, circ(0.27, 9), 0.33, 0.36, WHITE, q, 0)
        for k in (1, -1):  # barn doors
            V = [(-0.24, k * 0.27, 0.35), (0.24, k * 0.27, 0.35), (0.33, k * 0.50, 0.68), (-0.33, k * 0.50, 0.68)]
            t.add("leaf", V, [(0, 1, 2, 3)], DEEP, q)
    # screen: sun over waves
    s = at(0.95, 1.05, 1.15)
    t.box("matt", 3.0, 0.2, 2.35, NIGHT, s, 0.03, bot=True)
    for x in (-0.9, 0.9):
        t.box("matt", 0.16, 0.5, 0.65, NIGHT, s @ at(x, 0, -0.65), 0)
    pane(t, "matt", 2.75, 2.1, s @ at(0, -0.115, 0.125), PETROL * 1.3)
    frame(t, TQ, 2.92, 2.27, s @ at(0, -0.10, 0.04), 0.06)
    sun = [(x, -0.13, 0.95 + z) for x, z in arc_xz(0.72, 0, 180, 10)]
    t.add(GO, sun, [tuple(range(len(sun)))], WHITE, s)
    for i, w in enumerate((2.3, 1.7, 1.0)):
        pane(t, (OR, PI, OR)[i], w, 0.09, s @ at(0, -0.13, 0.72 - i * 0.2))
    # camera in profile
    c = at(-1.55, -0.35, 0.5)
    for a in (90, 210, 330):
        t.tube("matt", [(0, 0, 1.45), (0.75 * math.cos(D(a)), 0.75 * math.sin(D(a)), 0)], 0.06, WOODD, c)
    t.lathe("matt", [(0.2, 1.35), (0.2, 1.55)], 8, NIGHT, c)
    t.box("gloss", 1.35, 0.6, 0.95, TERRA, c @ at(0, 0, 1.55), 0.05, bot=True)
    t.box("matt", 1.37, 0.62, 0.16, CREAM, c @ at(0, 0, 1.75), 0)
    l = c @ at(0.67, 0, 2.05, 0, 0, 90)
    t.lathe("gloss", [(0.2, 0), (0.2, 0.3), (0.36, 0.62), (0.3, 0.62, TEAL), (0.001, 0.5, TEAL)], 10, NIGHT, l)
    t.tube(OR, [(x, y, 0.62) for x, y in circ(0.35, 10)], 0.035, m=l, closed=True)
    for x, r in ((-0.42, 0.46), (0.42, 0.38)):  # film reels
        q = c @ at(x, 0.12, 2.5 + r)
        disc(t, "matt", r, 0.24, q, DEEP, 12)
        t.tube((TQ, GO)[x > 0], [(u, -0.25, v) for u, v in circ(r - 0.02, 12)], 0.04, m=q, closed=True)
        for a, b in circ(r * 0.52, 5, 0.25):
            t.add("matt", [(a + u, -0.25, b + v) for u, v in circ(r * 0.2, 6)], [tuple(range(6))], CREAM, q)
    t.ball(RE, (-0.55, -0.33, 2.32), 0.08, m=c)
    return I


def en2s7():
    """Asking the way: a huge question mark at a crossing with signposts."""
    I = Isle("en2s7")
    t = I.t
    land(t, blob(0, 0.15, 2.95, 2.1, 18, 91, 0.05), TQ, SHORE, SHORED, ROCK, 91)
    way = lin("#fff0d0")
    for a, l in ((-90, 1.75), (24, 2.2), (156, 2.2)):
        t.box("matt", l, 0.62, 0.014, way, at(0, -0.05, 0.5, a) @ at(l / 2, 0), 0)
    t.lathe("matt", [(1.05, 0.5), (1.05, 0.72), (0.85, 0.86)], 12, STONED, at(0, 0.45))
    t.tube(OR, [(x, y + 0.45, 0.74) for x, y in circ(1.06, 12)], 0.04, closed=True)
    thick(t, "?", at(0, 0.45, 1.2, s=4.1), 0.095, GOLD, OR)
    boards = (
        (-2.05, 0.35, 3.0, ((2.62, -1, TERRA, 12), (2.02, 1, TEAL, -10), (1.42, -1, CREAM, 6))),
        (2.1, 0.25, 2.6, ((2.15, 1, CORAL, -8), (1.5, -1, MINT, 10))),
    )
    for x, y, h, arms in boards:
        p = at(x, y, 0.5)
        t.box("matt", 0.17, 0.17, h, WOODD, p, 0)
        t.ball(WI, (0, 0, h + 0.08), 0.13, m=p)
        for z, s, c, a in arms:
            A = [(-0.42, -0.23), (0.5, -0.23), (0.85, 0), (0.5, 0.23), (-0.42, 0.23)]
            A = A if s > 0 else [(-u, v) for u, v in A[::-1]]
            q = p @ at(0, -0.12, z, a)
            slats(t, A, 0, -0.06, "matt", c, 0.09, q)
            pane(t, "matt", 0.62, 0.08, q @ at(s * 0.08, -0.075, -0.04), PAPER if c is TERRA else DEEP)
    agave(t, at(-1.2, -0.95, 0.48), 0.38)
    bush(t, at(1.5, 1.25, 0.48), 0.4)
    bush(t, at(-1.35, 1.35, 0.48), 0.32)
    return I


def en2s8():
    """Writing a letter: a desk with a sheet and a lamp, and a red pillar box."""
    I = Isle("en2s8")
    t = I.t
    P = [(-3.0, -1.2), (-2.4, -1.8), (2.4, -1.8), (3.0, -1.2), (3.0, 1.4), (2.4, 2.0), (-2.4, 2.0), (-3.0, 1.4)]
    quay(t, P, OR, lin("#d8b196"), STONED)
    b = at(-0.95, 0.45, 0.5)
    t.box("matt", 3.5, 1.7, 0.16, WOOD, b @ at(0, 0, 1.4), 0.03, bot=True)
    for s in (1, -1):
        t.box("matt", 0.85, 1.4, 1.4, WOODD, b @ at(s * 1.22, 0), 0)
        for z in (0.12, 0.54, 0.96):
            t.box("matt", 0.7, 0.05, 0.36, WOOD * 0.85, b @ at(s * 1.22, -0.72, z), 0, bot=True)
            t.ball("gold", (s * 1.22, -0.78, z + 0.18), 0.06, GOLD, b)
    # sheet on a slope
    q = b @ at(-0.2, 0.1, 1.62, 0, -28)
    t.box("matt", 1.9, 0.1, 1.95, TERRAD, q @ at(0, 0.07), 0.02, bot=True)
    pane(t, "matt", 1.65, 1.75, q @ at(0, -0.02, 0.1), PAPER)
    frame(t, TQ, 1.95, 2.0, q @ at(0, 0.0, -0.02), 0.04)
    pane(t, OR, 0.6, 0.09, q @ at(-0.4, -0.035, 1.55))
    for i, w in enumerate((1.35, 1.35, 1.2, 1.35, 0.6)):
        pane(t, "matt", w, 0.065, q @ at((w - 1.35) / 2, -0.035, 1.28 - i * 0.22), PETROL)
    # lamp
    l = b @ at(-1.42, 0.35, 1.56)
    t.lathe("matt", [(0.26, 0), (0.26, 0.06), (0.05, 0.12)], 8, TEAL, l)
    t.tube("matt", [(0, 0, 0.08), (-0.25, 0, 0.85), (0.25, 0, 1.6)], 0.045, TEAL, l)
    h = l @ at(0.3, 0, 1.62, 0, 0, 155)
    t.lathe("matt", [(0.09, -0.1), (0.14, 0.05), (0.36, 0.42)], 9, TEAL, h)
    t.ball(WI, (0, 0, 0.36), 0.2, m=h)
    # ink and pen
    t.lathe("gloss", [(0.17, 0), (0.17, 0.2), (0.08, 0.24), (0.08, 0.3)], 8, INDIGO, b @ at(1.3, -0.2, 1.56))
    t.tube("matt", [(1.3, -0.2, 1.75), (1.55, -0.1, 2.5)], [0.02, 0.035], GOLD, b)
    # pillar box
    p = at(2.02, 0.05, 0.5)
    foot = [(0.66, 0, NIGHT), (0.66, 0.3, NIGHT)]
    cap = [(0.72, 2.5), (0.72, 2.68), (0.55, 2.86), (0.001, 2.98)]
    t.lathe("gloss", [*foot, (0.58, 0.3), (0.58, 2.45), *cap], 12, RED, p)
    t.box("matt", 0.7, 0.12, 0.13, NIGHT, p @ at(0, -0.56, 2.05), 0, bot=True)
    t.box("gloss", 0.82, 0.16, 0.06, REDD, p @ at(0, -0.58, 2.2), 0, bot=True)
    t.box("matt", 0.46, 0.06, 0.55, PAPER, p @ at(0, -0.575, 1.3), 0, bot=True)
    for i in range(3):
        pane(t, "matt", 0.32, 0.05, p @ at(0, -0.61, 1.68 - i * 0.13), DEEP)
    t.tube(GO, [(x, y, 2.59) for x, y in circ(0.73, 12)], 0.04, m=p, closed=True)
    # letter on its way
    e = I.part("bob.letter", at(1.85, -0.05, 4.35, 0, 0, -10))
    e.box("matt", 1.45, 0.08, 0.95, PAPER, at(0, 0.04, -0.47), 0, bot=True)
    frame(e, OR, 1.5, 1.0, at(0, 0, -0.5), 0.045)
    e.tube(OR, [(-0.72, -0.03, 0.46), (0, -0.05, -0.08), (0.72, -0.03, 0.46)], 0.035)
    disc(e, RE, 0.12, 0.05, at(0, -0.03, -0.1), n=8)
    bush(t, at(2.45, 1.25, 0.5), 0.36)
    return I


def en2s9():
    """A trip to the seaside: Ferris wheel on a pier with a ticket booth."""
    I = Isle("en2s9")
    t = I.t
    land(t, blob(0.5, 0.75, 2.4, 1.45, 16, 101, 0.05), GO, SAND, lin("#b98a80"), ROCK, 101)
    planks(t, 5.6, 1.35, at(-0.1, -0.85, 0.46), 14, WOOD)
    t.box("matt", 5.55, 0.1, 0.17, WOODD, at(-0.1, -1.5, 0.3), 0, bot=True)
    piles(t, [(x, -1.4) for x in (-2.75, -0.95, 0.8, 2.55)] + [(-2.75, -0.3)], 0.7)
    c = at(0.35, 0.65, 3.15)
    for y in (-0.42, 0.42):  # stand
        for s in (1, -1):
            t.tube("matt", [(s * 1.25, y * 1.4, -2.7), (0, y, 0)], 0.10, CREAM, c)
        t.tube("matt", [(-0.73, y * 1.22, -1.65), (0.73, y * 1.22, -1.65)], 0.06, CREAM, c)
    t.tube("gold", [(0, -0.55, 0), (0, 0.55, 0)], 0.15, GOLD, c)
    w = I.part("spin.wheel", c @ at(rx=90))
    R, n = 1.78, 8
    for z in (-0.24, 0.24):
        w.tube("matt", [(x, y, z) for x, y in circ(R, 16)], 0.05, STEEL, closed=True)
        for x, y in circ(R, n):
            w.tube("matt", [(0, 0, z), (x, y, z)], 0.036, STEEL)
    w.tube(TQ, [(x, y, 0.30) for x, y in circ(R, 16)], 0.055, closed=True)
    w.tube(OR, [(x, y, 0.29) for x, y in circ(0.75, 10)], 0.045, closed=True)
    w.prism(GO, circ(0.24, 8), 0.24, 0.36, WHITE, None, 0)
    for i, (x, y) in enumerate(circ(R + 0.12, n)):  # round cabins look upright in every position
        q = at(x, y)
        col = (RED, GOLD, TEAL, CORAL)[i % 4]
        w.lathe("gloss", [(0.24, -0.25), (0.33, -0.15), (0.33, 0.16), (0.24, 0.25)], 8, col, q)
        w.prism(WI, circ(0.16, 8), 0.25, 0.27, WHITE, q, 0)
    # ticket booth
    b = at(-2.15, -0.45, 0.52)
    t.box("matt", 0.95, 0.8, 1.25, PLASTER, b, 0)
    pane(t, WI, 0.6, 0.5, b @ at(0, -0.41, 0.6))
    t.box("matt", 0.8, 0.2, 0.07, TERRA, b @ at(0, -0.46, 0.52), 0, bot=True)
    for i in range(5):  # striped awning
        x = -0.55 + i * 0.22
        V = [(x, -0.72, 1.2), (x + 0.22, -0.72, 1.2), (x + 0.22, -0.2, 1.55), (x, -0.2, 1.55)]
        t.add("leaf", V, [(0, 1, 2, 3)], PAPER if i % 2 else RED, b)
    t.rings("matt", [flat(rect(1.1, 0.95), 1.25), flat(rect(0.05, 0.05), 1.95)], [REDD, RED], b)
    t.ball(GO, (0, 0, 2.0), 0.09, m=b)
    railing(t, [(x, -1.42, 0.52) for x in (0.8, 1.7, 2.6)], 0.42, CREAM)
    palm(t, at(2.45, 0.9, 0.45, 10), 2.5, 0.35, 7, 102, 1.0)
    for x, y in ((-1.9, -2.0), (0.6, -2.15), (-2.9, 1.2)):  # waves
        t.tube(CY, [(x + i * 0.22, y, 0.06 + 0.07 * (i % 2)) for i in range(6)], 0.03)
    return I


def en2s10():
    """Five steps: dark at the bottom, bright at the top, with a star as the goal."""
    I = Isle("en2s10")
    t = I.t
    land(t, blob(0, 0.2, 3.05, 1.95, 18, 111, 0.04), OR, SHORE, SHORED, ROCK, 111)
    steps = (
        (0.34, NIGHT, None, 0),
        (0.86, lin("#3b2a6e"), PI, 0.028),
        (1.38, lin("#8a4a7a"), PI, 0.045),
        (1.90, lin("#e08a5c"), OR, 0.06),
        (2.42, lin("#ffd98a"), GO, 0.08),
    )
    b = at(0, 0.45, 0.48, 28)  # turned, so that the treads can be seen from the front
    run, deep = 0.98, 1.9
    x0 = -2.5 * run
    for i, (h, c, neon, r) in enumerate(steps):  # the light grows with every step
        t.box("matt", run, deep, h, c * 0.8, b @ at(x0 + run * (i + 0.5)), 0, top=c)
        if neon:
            x, y, low = x0 + run * i - 0.03, deep / 2, steps[i - 1][0]
            t.tube(neon, [(x, y - 0.05, h), (x, -y - 0.03, h), (x, -y - 0.03, low + 0.03)], r, m=b)
            t.tube(neon, [(x, -y - 0.03, h), (x + run, -y - 0.03, h)], r, m=b)
    rise = (steps[4][0] - steps[0][0]) / 4
    rail = [(x0 + run * (k + 0.5), deep / 2 - 0.1, steps[0][0] + rise * k) for k in range(5)]
    for x, y, z in rail:
        t.tube("matt", [(x, y, z), (x, y, z + 0.8)], 0.04, CREAM, b)
    t.tube("matt", [(x, y, z + 0.8) for x, y, z in (rail[0], rail[-1])], 0.06, CREAM, b)
    s = I.part("bob.star", b @ at(x0 + run * 4.5, -0.1, 3.75, -28))
    s.prism("gold", star(0.8), -0.12, 0.12, GOLD, at(rx=90), 0, bot=True)
    s.tube(GO, [(x, -0.13, z) for x, z in star(0.84)], 0.06, closed=True)
    for i in range(5):  # rays
        a = D(126 + 72 * i)
        s.tube(GO, [(q * math.cos(a), 0, q * math.sin(a)) for q in (0.66, 1.0)], 0.04)
    t.ball("matt", (-2.65, -0.9, 0.5), 0.26, ROCKL)
    t.ball("matt", (-2.25, -1.05, 0.48), 0.17, ROCK)
    agave(t, at(2.1, -0.75, 0.48), 0.4)
    bush(t, at(-1.6, 1.3, 0.48), 0.32)
    return I


def en2s11():
    """Old timbered house: a ghost from the attic and gold coins."""
    I = Isle("en2s11")
    t = I.t
    land(t, blob(0, 0.15, 2.95, 2.1, 18, 121, 0.05), TQ, lin("#8c7a9c"), STONED, ROCK, 121)
    b = at(-0.75, 0.75, 0.48)

    def beam(x0, z0, x1, z1, y, w=0.13):
        stroke(t, WOODD * 0.6, [(x0 + 0.31, z0), (x1 + 0.31, z1)], b @ at(0, y), w)

    t.box("matt", 2.7, 2.0, 0.25, STONED, b, 0)
    t.box("matt", 2.5, 1.85, 1.4, PLASTER, b @ at(0, 0, 0.2), 0)
    t.box("matt", 2.95, 2.1, 1.2, PLASTER, b @ at(0, 0, 1.6), 0, bot=True)  # overhanging floor
    t.box("matt", 3.05, 2.2, 0.15, WOODD, b @ at(0, 0, 1.53), 0, bot=True)
    t.box("matt", 3.05, 2.2, 0.13, WOODD, b @ at(0, 0, 2.72), 0, bot=True)
    for x in (-1.17, -0.38, 0.38, 1.17):
        beam(x, 0.28, x, 1.52, -0.94)
    y = -1.07
    for x in (-1.4, -0.5, 0.5, 1.4):
        beam(x, 1.7, x, 2.72, y)
    for s in (1, -1):
        beam(s * 1.38, 1.72, s * 0.55, 2.7, y)
        pane(t, "matt", 0.5, 0.62, b @ at(s * 0.78, -0.945, 0.65), NIGHT)
    pane(t, WI, 0.72, 0.62, b @ at(0, y - 0.005, 1.9))
    beam(0, 1.9, 0, 2.52, y - 0.015, 0.06)
    pane(t, "matt", 0.62, 1.15, b @ at(0, -0.945, 0.25), TERRAD)
    t.ball("gold", (0.18, -0.97, 0.8), 0.05, GOLD, b)
    # steep roof with the open attic
    z0, zr, hw, n = 2.8, 5.0, 1.72, 5
    for y, F in ((-1.03, (0, 1, 2)), (1.03, (2, 1, 0))):
        t.add("matt", [(-1.45, y, z0), (1.45, y, z0), (0, y, zr - 0.28)], [F], PLASTER, b)
    for s in (1, -1):
        p = lambda u, k: (s * (hw * (1 - u) + k * 0.09), z0 - 0.12 + (zr - z0) * u + k * 0.07)
        for i in range(n):
            u0, u1 = i / n, (i + 1) / n
            V = [(x, q, z) for q in (-1.32, 1.25) for x, z in (p(u0, 0), p(u1, 0), p(u1, 0.3), p(u0, 1.3))]
            F = [(0, 3, 2, 1), (4, 5, 6, 7), (3, 7, 6, 2), (0, 4, 7, 3), (0, 1, 5, 4)]
            t.add("matt", V, F if s > 0 else [f[::-1] for f in F], (TERRAD, TERRA)[i % 2] * 0.95, b)
        t.tube(OR, [(s * (hw + 0.04), -1.36, z0 - 0.1), (0, -1.36, zr - 0.08)], 0.04, m=b)
        beam(s * 1.0, z0 + 0.05, s * 0.42, z0 + 1.3, -1.045)
    t.tube("matt", [(0, -1.35, zr - 0.08), (0, 1.28, zr - 0.08)], 0.13, TERRAD, b)  # ridge
    disc(t, WI, 0.42, 0.03, b @ at(0, -1.03, 3.45), n=10)
    t.tube("matt", [(x, -1.08, 3.45 + z) for x, z in circ(0.44, 10)], 0.06, WOODD, b, closed=True)
    t.box("matt", 0.42, 0.42, 1.5, STONED, b @ at(-0.85, 0.35, 3.6, 0, 0, -4), 0)
    t.box("matt", 0.54, 0.54, 0.14, TERRAD, b @ at(-0.96, 0.35, 5.05, 0, 0, -4), 0, bot=True)
    # ghost
    g = I.part("bob.ghost", at(1.85, -0.1, 3.0))
    O = [(0.62 * math.cos(D(a)), 0.35 + 0.72 * math.sin(D(a))) for a in range(0, 181, 30)]
    O += [(-0.72, -0.75), (-0.42, -0.48), (-0.14, -0.85), (0.16, -0.5), (0.44, -0.85), (0.74, -0.6)]
    g.prism("gloss", O, -0.17, 0.17, PAPER, at(rx=90), 0.05, bot=True)
    g.tube(TQ, [(x, -0.05, z) for x, z in offset(O, 0.05)], 0.05, closed=True)
    for x in (-0.22, 0.22):
        g.add("matt", [(x + u * 0.8, -0.185, 0.48 + v * 1.25) for u, v in circ(0.12, 8)], [tuple(range(8))], NIGHT)
        g.tube("gloss", [(x * 2.6, -0.1, 0.12), (x * 4.1, -0.25, 0.32)], [0.14, 0.09], PAPER)
    g.add("matt", [(u, -0.185, 0.12 + v * 1.2) for u, v in circ(0.11, 8)], [tuple(range(8))], NIGHT)
    # coins
    for x, y, n in ((1.35, -0.75, 5), (1.72, -0.95, 3), (2.05, -0.62, 7), (1.68, -0.45, 9)):
        for k in range(n):
            coin(t, at(x + 0.02 * (k % 2), y, 0.5 + k * 0.085, 20 * k), 0.21)
    q = at(0.78, -1.02, 0.98, 14)
    t.prism("gold", circ(0.48, 12), 0, 0.12, GOLD, q @ at(rx=90), 0, bot=True)
    t.tube(GO, [(x, -0.13, z) for x, z in circ(0.44, 12)], 0.04, m=q, closed=True)
    slats(t, star(0.24), 0, -0.15, "gold", GOLD * 0.7, 0.03, q)
    lantern(t, at(-2.5, -0.45, 0.48), 1.35)
    return I


def en2s12():
    """Capital and small letters: a round typewriter with two giant keys, A and a."""
    I = Isle("en2s12")
    t = I.t
    land(t, blob(0, 0.2, 3.0, 2.05, 18, 131, 0.04), GO, SHORE, SHORED, ROCK, 131)
    b = at(0, 0.45, 0.5)
    # body: half width, depth and height along its side
    side = [
        (1.75, -1.45, 0.0),
        (1.75, -1.45, 0.32),
        (1.68, -0.55, 0.72),
        (1.5, -0.25, 1.45),
        (1.42, 0.15, 1.75),
        (1.42, 0.95, 1.75),
        (1.5, 1.25, 1.35),
        (1.75, 1.25, 0.0),
    ]
    n = len(side)
    V = [(s * w, y, z) for s in (-1, 1) for w, y, z in side]
    F = [(i, i + n, i + 1 + n, i + 1) for i in range(n - 1)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    t.add("gloss", V, F, TEAL, b)
    for s in (1, -1):
        t.tube(TQ, [(s * (w + 0.03), y, z) for w, y, z in side[1:6]], 0.04, m=b)
    for i in range(9):  # fan of type bars
        x, z = math.cos(D(20 + 17.5 * i)), math.sin(D(20 + 17.5 * i))
        t.tube("matt", [(0.25 * x, -0.62, 0.85 + 0.2 * z), (0.92 * x, -0.42, 0.88 + 0.62 * z)], 0.04, STEEL, b)
    for r in range(3):
        for i in range(7 - r % 2):
            k = b @ at((i - (6 - r % 2) / 2) * 0.44, -1.24 + r * 0.29, 0.40 + r * 0.13, 0, 20)
            t.lathe("matt", [(0.10, 0), (0.17, 0.09), (0.15, 0.14)], 6, PAPER if (i * 2 + r) % 5 else CORAL, k)
    # carriage with a sheet
    t.tube("matt", [(-1.95, 0.6, 1.98), (1.95, 0.6, 1.98)], 0.25, NIGHT, b, 7)
    for s in (1, -1):
        t.tube("gold", [(s * 1.95, 0.6, 1.98), (s * 2.18, 0.6, 1.98)], 0.17, GOLD, b, 7)
    page = ((2.0, 0.72), (2.7, 0.82), (3.3, 1.08))
    for (z0, y0), (z1, y1) in zip(page, page[1:]):
        V = [(-0.85, y0, z0), (0.85, y0, z0), (0.85, y1, z1), (-0.85, y1, z1)]
        t.add("leaf", V, [(0, 1, 2, 3)], PAPER, b)
    for i, l in enumerate((1.2, 1.2, 0.7)):
        pane(t, "matt", l, 0.07, b @ at((l - 1.2) / 2, 0.80 - 0.03 * i, 2.9 - i * 0.22, 0, -8), PETROL)
    # giant keys on levers
    for ch, x, z, r, neon, col in (("A", -1.75, 4.1, 1.08, OR, TERRA), ("a", 1.85, 3.45, 0.82, TQ, PETROL)):
        s = 1 if x > 0 else -1
        t.tube("matt", [(s * 1.5, 0.2, 0.9), (s * 2.25, 0.1, 1.3), (x + s * 0.2, 0.15, z - r)], 0.09, STEEL, b)
        k = b @ at(x, 0.1, z)
        face = [(r * 0.94, 0.16, PAPER), (0.001, 0.15, PAPER)]
        t.lathe("gloss", [(r * 0.8, -0.18), (r, 0.05), (r * 0.94, 0.16), *face], 12, col, k @ at(rx=90))
        t.tube(neon, [(u, -0.13, v) for u, v in circ(r, 12)], 0.06, m=k, closed=True)
        g = r * (1.12 if ch == "A" else 1.4)
        low, w = (0.5, 0.085) if ch == "A" else (0.31, 0.065)
        thick(t, ch, k @ at(0, -0.2, -g * low, s=g), w, DEEP, None, "matt")
    agave(t, at(-2.5, -0.5, 0.48), 0.38)
    return I


def sail(t, m, w0, w1, h, col, band, swell=0.45):
    """Square sail facing the front, filled by the wind; w0 at the foot, w1 at the head."""
    n, k = 4, 3
    p = lambda i, j: (
        (i / n - 0.5) * (w0 + (w1 - w0) * j / k),
        -swell * max(0, math.sin(math.pi * i / n)) ** 0.7 * math.sin(math.pi * (0.12 + 0.8 * j / k)),
        h * j / k,
    )
    for j in range(k):
        V = [p(i, j + d) for d in (0, 1) for i in range(n + 1)]
        t.add("leaf", V, [(i, i + 1, i + n + 2, i + n + 1) for i in range(n)], band if j == 1 else col, m)
    for j, w in ((0, w0), (k, w1)):
        t.tube("matt", [(-w / 2 - 0.12, 0, h * j / k), (w / 2 + 0.12, 0, h * j / k)], 0.055, WOODD, m)


def en_w2_finale():
    """The captain's sailing ship and an open treasure chest on a sandbank."""
    I = Isle("en-w2-finale")
    t = I.t
    # hull: outlines at rising heights k, stern on the left (u = 0), bow on the right
    U = np.linspace(0, 1, 9)
    half = lambda u: 0.92 * (0.72 + 0.28 * min(1, u * 4)) * (1 - max(0, (u - 0.45) / 0.55) ** 2.3) + 0.02
    rail = lambda u: 1.45 + 0.75 * max(0, (0.34 - u) / 0.34) ** 0.6 + 0.55 * max(0, (u - 0.6) / 0.4) ** 2

    def hullpoint(u, k, side, inset=0.0, drop=0.0):
        return (
            -2.75 + 5.35 * u + (u - 0.42) * (k - 1) * 1.15,
            0.75 + side * max(0.01, half(u) * (0.62 + 0.38 * k**0.6) - inset),
            -0.4 + (rail(u) - drop + 0.4) * k,
        )

    ring = lambda *a: [hullpoint(u, a[0], -1, *a[1:]) for u in U] + [hullpoint(u, a[0], 1, *a[1:]) for u in U[::-1]]
    K = (0, 0.3, 0.55, 0.78, 1)
    for i, c in enumerate((TERRAD * 0.7, TERRA, TERRAD * 1.2, TERRA)):
        t.rings("matt", [ring(K[i]), ring(K[i + 1])], [c, c * 1.1], top=False)
    t.rings("matt", [ring(1), ring(1, 0.1), ring(1, 0.1, 0.32)], [CREAM, CREAM, WOODD], top=False)
    deck = ring(1, 0.1, 0.32)
    n = len(deck)
    t.add("matt", deck, [(i, i + 1, n - 2 - i, n - 1 - i) for i in range(n // 2 - 1)], WOOD)
    t.tube("gold", [(x, y - 0.02, z) for x, y, z in ring(1)[:9]], 0.055, GOLD)
    t.tube(OR, [(x, y - 0.05, z) for x, y, z in ring(0.78)[:9]], 0.045)
    water = ring(0.3)
    near, far = [(x, y - 0.12, 0.05) for x, y, _ in water[:8]], [(x, y + 0.12, 0.05) for x, y, _ in water[10:]]
    t.tube(TQ, [*near, (hullpoint(1, 0.3, 1)[0] + 0.1, 0.75, 0.05), *far], 0.035, closed=True)
    for u in (0.12, 0.32, 0.47, 0.62):  # portholes
        x, y, z = hullpoint(u, 0.66, -1)
        disc(t, WI, 0.13, 0.06, at(x, y + 0.02, z), n=8)
    for u in (0.05, 0.15):  # cabin at the stern
        x, y, z = hullpoint(u, 0.89, -1)
        pane(t, WI, 0.3, 0.28, at(x, y - 0.05, z - 0.14))
    bx, _, bz = hullpoint(1, 1, 1)
    t.tube("matt", [(bx - 0.7, 0.75, bz - 0.1), (bx + 0.62, 0.75, bz + 0.42)], [0.09, 0.05], WOODD)
    t.ball(GO, (bx + 0.62, 0.75, bz + 0.42), 0.09)
    # masts, pennants and sails
    for x, top in ((-0.85, 5.75), (1.0, 5.1)):
        t.tube("matt", [(x, 0.8, 1.0), (x, 0.8, top)], [0.10, 0.06], WOODD)
        t.ball(GO, (x, 0.8, top + 0.05), 0.09)
        t.add("leaf", [(x, 0.8, top - 0.05), (x, 0.8, top - 0.45), (x - 0.85, 0.7, top - 0.32)], [(0, 1, 2)], TEAL)
    stripe = lin("#e2604a")
    sail(t, at(-0.85, 0.65, 2.05), 2.3, 1.95, 1.75, PAPER, stripe)
    sail(t, at(-0.85, 0.65, 4.0), 1.75, 1.35, 1.2, PAPER, stripe, 0.32)
    sail(t, at(1.1, 0.65, 2.1), 1.65, 1.35, 2.2, PAPER, stripe, 0.36)
    t.add("leaf", [(bx + 0.4, 0.75, bz + 0.35), (1.35, 0.72, 4.7), (1.95, 0.6, 2.3)], [(0, 1, 2)], CREAM)  # jib
    for a, b in (((-2.6, 2.05), (-0.85, 5.2)), ((-0.85, 5.6), (1.0, 5.0))):  # ropes
        t.tube("matt", [(a[0], 0.8, a[1]), (b[0], 0.8, b[1])], 0.015, NIGHT)
    # steering wheel
    w = at(-2.05, 0.6, 2.45)
    t.tube("matt", [(x, 0, z) for x, z in circ(0.3, 8)], 0.045, WOOD, w, closed=True)
    for x, z in circ(0.42, 4, 0.5)[:2]:
        t.tube("matt", [(x, 0, z), (-x, 0, -z)], 0.03, WOOD, w)
    t.tube("matt", [(0, 0.05, -0.65), (0, 0.05, 0)], 0.07, WOODD, w)
    # sandbank with the chest
    land(t, blob(0.35, -1.45, 1.75, 0.72, 13, 141, 0.05), GO, SAND, SANDD, ROCK, 141, h=0.42)
    c = at(1.0, -1.4, 0.42, -8)
    t.box("matt", 1.25, 0.72, 0.6, WOOD, c, 0)
    for x in (-0.5, 0, 0.5):
        t.box("gold", 0.11, 0.76, 0.62, GOLD, c @ at(x, 0), 0)
    t.box("gold", 0.24, 0.06, 0.26, GOLD, c @ at(0, -0.38, 0.32), 0, bot=True)
    t.box(GO, 1.1, 0.58, 0.04, WHITE, c @ at(0, 0, 0.6), 0)
    l = c @ at(0, 0.36, 0.62, 0, 14)  # open lid
    A = [(0.23 * math.sin(D(a)), 0.33 - 0.33 * math.cos(D(a))) for a in range(0, 181, 36)]
    t.rings("matt", [[(x, y, z) for y, z in A] for x in (-0.64, 0.64)], [WOOD, WOOD * 0.8], l, bot=True)
    pane(t, "matt", 1.16, 0.58, l @ at(0, -0.02, 0.04), TERRAD)
    frame(t, OR, 1.26, 0.66, l @ at(0, 0.02), 0.035)
    for i in range(9):
        m = c @ at(-0.42 + 0.21 * (i % 5), -0.14 + 0.22 * (i // 5), 0.64 + 0.03 * (i % 3), 0, 18 * (i % 3 - 1), 12)
        coin(t, m, 0.14)
    for x, y in ((-0.15, -1.6), (0.1, -1.72), (0.05, -1.4)):
        coin(t, at(x, y, 0.42), 0.13)
    g = I.part("bob.gem", c @ at(0, -0.05, 1.35))
    g.lathe(TQ, [(0.001, -0.26), (0.22, 0.03), (0.13, 0.16)], 6, WHITE)
    agave(t, at(-0.85, -1.35, 0.4), 0.36)
    return I
