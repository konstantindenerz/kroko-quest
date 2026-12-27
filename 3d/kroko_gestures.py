# Gestures towards the player: Kroko keeps surfing, only the upper body and the shades move.
# Every clip starts and ends in the first pose of "surf" and drives nothing below the spine; see src/stage/gestures.js
# for when they are shown. Hooks: bones(), free_shades(), face(), clips(), channels().
# Right arm poses are written for the left side and mirrored by the rig. Units as in kroko_anim.py.
import math
import numpy as np
from lib import sstep

NAMES = ("shaka", "pistols", "thumbsup", "wink", "salute", "point", "nod", "cheerup", "look")
CAMERA = 22  # degrees: where the camera stands for the surfing figure, seen from straight ahead (+ towards the nose of the board)
SHADES = (0, -0.207, 1.834)
v3 = lambda *x: np.array(x, float)


# hooks for the model
def bones(bone):
    bone("shades", SHADES, "head")


def free_shades(parts, ids, name="gear.shades"):
    """The shades were built as a part of the head; now they hang on their own bone and can slide down the snout."""
    for prims in parts[name].values():
        for p in prims:
            p[3][p[3] == ids["head"]] = ids["shades"]


def face(c, L, T):
    """shades: 0 = in place, 1 = pushed down so that the eyes look over the rim."""
    s = float(c["shades"][0])
    a = math.radians(-7 * s)  # the temples stay near the ears
    L["shades"] = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    T["shades"] = v3(0, -0.034, -0.070) * s


def channels(rig, name, used):
    """The bones a gesture drives: spine, head and the arms it needs. Everything else goes on surfing."""
    if name not in NAMES:
        return rig.names
    arms = used[name]
    out = ["spine", "chest", "neck", "head", "jaw", "shades"]
    out += [p + "." + s for s in "LR" for p in ("eye", "lid", "brow")]
    return out + [
        n
        for n in rig.names
        if n[-2:] in ("." + s for s in arms)
        and n[:4] in ("clav", "arm.", "fore", "hand", "idx1", "idx2", "mid1", "mid2", "pin1", "pin2", "thb1", "thb2")
    ]


# poses
def unit(a):
    a = np.asarray(a, float)
    return a / np.linalg.norm(a)


def hold(rig, wrist, fingers, palm, elbow, near=None):
    """Arm and hand for a wrist position, a direction of the fingers and a palm normal (chest space, left side)."""
    import kroko_anim as K

    u = unit(fingers)
    n = unit(palm - u * (np.asarray(palm, float) @ u))
    goal = np.stack([u, np.cross(n, u), n], 1) @ np.stack([rig.U, rig.V, rig.N], 1).T
    base = np.stack([rig.U, rig.V, rig.N], 1)
    best = None
    for t in range(-90, 121, 10):
        for st in ((40, 20, 90), (80, 60, 90), (40, 90, 110), (30, -30, 80)):
            c, e = rig.reach(np.asarray(wrist, float), t, 0, st)
            if e > 0.004 or not -60 < c[0] < 170 or abs(c[1]) > 130:
                continue
            A = rig.arm(c)[0] @ K.rot(rig.N, c[2])
            R = base.T @ A.T @ goal @ base  # = turn(U, p) turn(-V, flex) turn(N, side)
            # in the frame (U, V, N) = (x, y, z): Rx(p) Ry(-flex) Rz(side)
            side = math.degrees(math.atan2(-R[0, 1], R[0, 0]))
            flex = -math.degrees(math.asin(np.clip(R[0, 2], -1, 1)))
            p = math.degrees(math.atan2(-R[1, 2], R[2, 2]))
            cost = (
                np.linalg.norm(rig.elbow(c) - elbow) * 100
                + max(0, abs(flex) - 55) * 1.5
                + max(0, abs(side) - 28) * 1.5
                + max(0, abs(p - 20) - 95) * 1.5
            )
            if near is not None:
                cost += np.abs(c[:4] - near[:4]).sum() * 0.02
            if best is None or cost < best[0]:
                best = (cost, v3(c[0], c[1], c[2], c[3], p), v3(flex, side))
    print("HOLD arm", np.round(best[1]), "hand", np.round(best[2]), "cost %.1f" % best[0])
    return best[1], best[2]


def clips(rig, all_clips):
    """Returns (list of clips, arms used per clip)."""
    import kroko_anim as K

    key, S, blink = K.key, K.S, K.blink
    surf = {k: np.array(v, float) for k, v in K.BASE.items()}
    surf.update({k: np.array(v, float) for k, v in next(c for c in all_clips if c[0] == "surf")[2](0).items()})
    FIST, OPEN = v3(88, 88, 88, 55), v3(4, 6, 10, -12)
    SHAKA, GUN, TWO, ONE, YOU, THUMB = (
        v3(96, 96, -4, -46),
        v3(0, 90, 92, -40),
        v3(0, 0, 94, 62),
        v3(-4, 92, 94, 74),
        v3(-4, 92, 94, -26),
        v3(94, 94, 94, -58),
    )
    # Body turned to the player; the legs and the hips stay in the surf stance (hips 34 degrees towards the nose of
    # the board)
    LOOK = dict(
        spine=v3(-2, -1, -3),
        chest=v3(-3, 2, -1),
        neck=v3(2, 0, -8),
        head=v3(5, 0, -10),
        jaw=v3(1),
        lid=v3(2, 2),
        brow=v3(5, 0, 8, 0),
        eye=v3(0, 0),
    )

    def play(dur, on=0.46, off=0.55, **over):
        """Body for one gesture: turns to the player, holds, turns back. over: name -> function(t, e) added to LOOK."""

        def f(t):
            e = float(sstep(t, 0.04, on) * sstep(t, dur - 0.04, dur - off))
            o = {}
            for k in LOOK:
                o[k] = surf[k] + (LOOK[k] + (over[k](t) if k in over else 0) - surf[k]) * e
            # a small dip before and after the turn gives the move weight
            o["spine"] = o["spine"] + v3(
                3.5 * (math.exp(-(((t - 0.16) / 0.09) ** 2)) + math.exp(-(((t - dur + 0.22) / 0.11) ** 2))), 0, 0
            )
            o["lid"] = o["lid"] + v3(1, 1) * blink(t, 0.06, dur - 0.30)
            o["root"], o["hips"], o["board"] = surf["root"], surf["hips"], surf["board"]
            for k in ("footL", "footR", "knee", "tail", "tailup"):
                o[k] = surf[k]
            return o

        return f

    def arm(side, dur, poses, fing, t):
        """poses: (time, (arm, hand)), fing: (time, fingers); both ends are the surf pose."""
        a0, h0, f0 = surf["arm" + side], surf["hand" + side], surf["fing" + side]
        return {
            "arm" + side: key(t, (0, a0), *[(x, p[0]) for x, p in poses], (dur, a0)),
            "hand" + side: key(t, (0, h0), *[(x, p[1]) for x, p in poses], (dur, h0)),
            "fing" + side: key(t, (0, f0), *fing, (dur, f0)),
        }

    plus = lambda p, a=(0, 0, 0, 0, 0), h=(0, 0): (p[0] + v3(*a), p[1] + v3(*h))
    near = surf["armR"]
    out, used = [], {}

    def add(name, dur, fn, arms=""):
        out.append((name, dur, fn, 0))
        used[name] = arms

    # Shaka: hand beside the face, back of the hand to the player, thumb and little finger out, a loose wiggle
    sh = hold(rig, v3(0.41, -0.25, 1.44), (0.10, -0.10, 1), (-0.25, 1, 0.1), v3(0.42, -0.06, 1.17), near)
    B1 = play(2.6, head=lambda t: v3(2 * S(t, 0.52), -8, 3), chest=lambda t: v3(0, 2, 0), jaw=lambda t: v3(2))

    def shaka(t):
        g = sstep(t, 0.50, 0.66) * sstep(t, 1.95, 1.75)
        w = S(t - 0.5, 0.36)
        o = B1(t)
        o.update(
            arm(
                "R",
                2.6,
                [
                    (0.18, plus((near, surf["handR"]), (-14, 8, 14, 0, 0))),
                    (0.50, plus(sh, (6, 0, -8, 0, 0))),
                    (0.64, sh),
                    (1.95, sh),
                ],
                [(0.34, SHAKA), (2.1, SHAKA)],
                t,
            )
        )
        o["armR"][4] += 26 * w * g
        o["handR"][1] += 7 * w * g
        return o

    add("shaka", 2.6, shaka, "R")

    # Finger pistols: both hands at the hips of an 80s hero, two light clicks in turn, thumbs up in between
    gun = hold(rig, v3(0.29, -0.32, 1.27), (0.30, -0.76, 0.56), (-1, 0, 0.05), v3(0.40, -0.02, 1.12), near)
    B2 = play(
        2.7,
        head=lambda t: v3(1, 7 * key(t, (0, [-1]), (0.95, [-1]), (1.15, [1]), (2.7, [1]))[0], 0),
        chest=lambda t: v3(0, 3 * key(t, (0, [-1]), (0.95, [-1]), (1.15, [1]), (2.7, [1]))[0], 0),
        jaw=lambda t: v3(2),
    )

    def pistols(t):
        o = B2(t)
        for s, at in (("R", 0.78), ("L", 1.18)):
            k = math.exp(-(((t - at) / 0.07) ** 2)) + math.exp(-(((t - at - 0.72) / 0.07) ** 2)) * 0.8 if t < 2.2 else 0
            o.update(
                arm(
                    s,
                    2.7,
                    [
                        (0.20, plus((surf["arm" + s], surf["hand" + s]), (-16, 14, 26, 0, 0))),
                        (0.52, plus(gun, (4, 0, -8, 0, 0))),
                        (0.66, gun),
                        (2.08, gun),
                    ],
                    [(0.36, GUN), (2.2, GUN)],
                    t,
                )
            )
            o["arm" + s] = o["arm" + s] + v3(0, 0, 11 * k, 0, 0)
            o["hand" + s] = o["hand" + s] + v3(0, 13 * k)
            o["fing" + s] = o["fing" + s] + v3(0, 0, 0, 44 * k)
        return o

    add("pistols", 2.7, pistols, "LR")

    # Thumbs up with a nod
    th = hold(rig, v3(0.38, -0.36, 1.40), (-0.70, -0.70, 0.06), (-0.70, 0.70, 0), v3(0.42, -0.08, 1.14), near)
    B3 = play(
        2.4,
        head=lambda t: key(
            t, (0, [0, 5, 2]), (0.62, [-7, 5, 2]), (0.80, [9, 5, 2]), (1.02, [0, 5, 2]), (2.4, [0, 5, 2])
        ),
        jaw=lambda t: v3(2),
    )

    def thumbsup(t):
        o = B3(t)
        o.update(
            arm(
                "R",
                2.4,
                [
                    (0.18, plus((near, surf["handR"]), (-20, 6, 26, 0, 0))),
                    (0.48, plus(th, (8, 0, -10, 0, 0))),
                    (0.62, plus(th, (-3, 0, 3, 0, 0))),
                    (0.76, th),
                    (1.8, th),
                ],
                [(0.28, FIST), (0.46, THUMB), (1.9, THUMB)],
                t,
            )
        )
        return o

    add("thumbsup", 2.4, thumbsup, "R")

    # The shades: one finger on the outer corner draws them down, a wink over the rim, and up again
    pose = {k: LOOK[k] + d for k, d in (("neck", v3(3, 0, 0)), ("head", v3(9, -5, 0)))}
    N, Hd = K.eul(pose["neck"]), K.eul(pose["head"])
    H = rig.H
    inchest = lambda p: H["neck"] + N @ (H["head"] - H["neck"] + Hd @ (p - H["head"]))
    mirror = v3(-1, 1, 1)

    def touch(s):
        """Fingertip on the upper outer corner of the frame, for the right hand, as a left side pose."""
        p = v3(-0.120, -0.186, 1.862) + v3(0, -0.034, -0.070) * s
        q = inchest(p) * mirror
        u = unit(v3(-0.80, -0.02, 0.36))
        n = unit(v3(-0.30, 0.62, -0.60) - u * (v3(-0.30, 0.62, -0.60) @ u))
        v = np.cross(n, u)
        return hold(rig, q - u * 0.200 - v * 0.036, u, n, v3(0.46, -0.10, 1.38), near)

    up_, low = touch(0), touch(1)
    off = lambda p: plus(p, (6, -8, -14, 0, 0))
    slide = lambda t: key(t, (0, [0]), (0.72, [0]), (1.06, [1]), (2.02, [1]), (2.32, [0]), (3.2, [0]))[0]
    B4 = play(
        3.2,
        neck=lambda t: v3(1, 0, 3),
        head=lambda t: v3(6, -5, 2) + v3(3, 0, 0) * slide(t),
        jaw=lambda t: v3(1 + 2 * slide(t)),
        eye=lambda t: v3(0, 13 * slide(t)),
        brow=lambda t: v3(7, 9, 12, 17) * slide(t),
        lid=lambda t: v3(
            -9 + 57 * sstep(t, 1.36, 1.44) * sstep(t, 1.74, 1.64),
            -15 + 12 * sstep(t, 1.36, 1.44) * sstep(t, 1.74, 1.64),
        )
        * slide(t),
    )

    def wink(t):
        o = B4(t)
        o.update(
            arm(
                "R",
                3.2,
                [
                    (0.18, plus((near, surf["handR"]), (-10, 4, 16, 0, 0))),
                    (0.54, off(up_)),
                    (0.70, up_),
                    (1.06, low),
                    (2.02, low),
                    (2.32, up_),
                    (2.50, off(up_)),
                ],
                [(0.36, ONE), (2.6, ONE)],
                t,
            )
        )
        o["shades"] = v3(slide(t))
        return o

    add("wink", 3.2, wink, "R")

    # Two-finger salute from the temple
    q = inchest(v3(-0.165, -0.165, 1.915)) * mirror
    u = unit(v3(-0.62, -0.06, 0.78))
    n = v3(-0.30, -0.86, -0.30)
    n = unit(n - u * (n @ u))
    s0 = hold(rig, q - u * 0.205, u, n, v3(0.50, -0.10, 1.40), near)
    s1 = hold(rig, v3(0.42, -0.34, 1.66), (0.22, -0.42, 0.88), (-0.1, -0.9, -0.4), v3(0.47, -0.12, 1.42), s0[0])
    B5 = play(
        2.3,
        head=lambda t: key(
            t,
            (0, [2, 3, -2]),
            (0.62, [6, 4, -3]),
            (0.95, [6, 4, -3]),
            (1.10, [-3, 8, 3]),
            (1.35, [1, 7, 3]),
            (2.3, [1, 7, 3]),
        ),
        jaw=lambda t: v3(1 + 2 * sstep(t, 0.95, 1.15)),
    )

    def salute(t):
        o = B5(t)
        o.update(
            arm(
                "R",
                2.3,
                [
                    (0.16, plus((near, surf["handR"]), (-10, 4, 14, 0, 0))),
                    (0.56, s0),
                    (0.90, s0),
                    (1.08, plus(s1, (4, 0, -8, 0, 0))),
                    (1.22, s1),
                    (1.66, s1),
                ],
                [(0.34, TWO), (1.75, TWO)],
                t,
            )
        )
        return o

    add("salute", 2.3, salute, "R")

    # You! An open point at the player with a nod. The thumb stays out: from the front a single finger could be misread
    pt = hold(rig, v3(0.40, -0.36, 1.45), (-0.12, -0.88, 0.46), (-0.90, 0, -0.35), v3(0.48, -0.10, 1.22), near)
    B6 = play(
        2.3,
        head=lambda t: key(
            t, (0, [0, -6, 2]), (0.60, [-4, -6, 2]), (0.78, [7, -6, 2]), (1.0, [0, -6, 2]), (2.3, [0, -6, 2])
        ),
        chest=lambda t: v3(1, 0, 5),
        jaw=lambda t: v3(3),
    )

    def point(t):
        k = math.exp(-(((t - 1.14) / 0.08) ** 2))
        o = B6(t)
        o.update(
            arm(
                "R",
                2.3,
                [
                    (0.20, plus((near, surf["handR"]), (-24, 20, 40, 0, 0))),
                    (0.50, plus(pt, (2, 0, -10, 0, 0))),
                    (0.64, pt),
                    (1.7, pt),
                ],
                [(0.36, YOU), (1.8, YOU)],
                t,
            )
        )
        o["armR"][2] += 12 * k
        return o

    add("point", 2.3, point, "R")

    # A slow nod with a wide grin, the arms keep the balance
    add(
        "nod",
        2.2,
        play(
            2.2,
            head=lambda t: key(
                t,
                (0, [0, 7, 1]),
                (0.48, [-7, 7, 1]),
                (0.74, [10, 7, 1]),
                (1.0, [-3, 7, 1]),
                (1.22, [6, 7, 1]),
                (1.5, [0, 7, 1]),
                (2.2, [0, 7, 1]),
            ),
            jaw=lambda t: v3(3),
        ),
    )

    # After a mistake: a flat hand on the heart, then the open hand to the player - never mind, on we go
    hrt = hold(rig, v3(0.115, -0.235, 1.235), (-0.94, -0.10, 0.30), (0.02, 1, 0.10), v3(0.40, -0.14, 1.13), near)
    give = hold(rig, v3(0.42, -0.30, 1.44), (0.42, -0.56, 0.70), (-0.10, -0.70, 0.70), v3(0.42, -0.06, 1.14), hrt[0])
    B8 = play(
        2.9,
        head=lambda t: key(
            t,
            (0, [3, -6, 0]),
            (0.7, [6, -8, 0]),
            (1.25, [4, -7, 0]),
            (1.55, [-4, 6, 2]),
            (1.80, [7, 6, 2]),
            (2.05, [0, 6, 2]),
            (2.9, [0, 6, 2]),
        ),
        jaw=lambda t: v3(-1 + 3 * sstep(t, 1.3, 1.6)),
    )

    def cheerup(t):
        o = B8(t)
        pat = 5 * math.exp(-(((t - 0.86) / 0.07) ** 2))
        o.update(
            arm(
                "R",
                2.9,
                [
                    (0.18, plus((near, surf["handR"]), (-20, 10, 20, 0, 0))),
                    (0.60, hrt),
                    (1.12, hrt),
                    (1.52, plus(give, (3, 0, -6, 0, 0))),
                    (1.66, give),
                    (2.25, give),
                ],
                [(0.4, v3(6, 8, 12, 0)), (1.12, v3(6, 8, 12, 0)), (1.5, OPEN), (2.3, OPEN)],
                t,
            )
        )
        o["armR"][2] -= pat
        return o

    add("cheerup", 2.9, cheerup, "R")

    # Calm: only a look and a small smile, also for reduced motion
    add("look", 3.0, play(3.0, on=0.9, off=0.9, head=lambda t: v3(0, 4, 1), jaw=lambda t: v3(-1)))
    return out, used
