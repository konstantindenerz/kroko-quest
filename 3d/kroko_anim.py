# Animation clips for Kroko. Pure numpy: every clip is a function of time that returns control values,
# feet are planted by inverse kinematics, tail and jacket follow through a spring simulation.
# Axes as in build_kroko.py: Z up, Kroko looks towards -Y, ".L" is +X.
import math
import numpy as np
import kroko_gestures
from lib import cv, sstep

FPS, TAU, DEG = 30, 2 * math.pi, math.pi / 180
v3 = lambda *x: np.array(x, float)
MOVED = ("root", "hips", "brow.L", "brow.R", "shades")  # bones that also shift
MIR = np.diag([-1.0, 1, 1])


def rot(axis, deg):
    a = np.asarray(axis, float)
    a = a / np.linalg.norm(a)
    t = deg * DEG
    x = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + math.sin(t) * x + (1 - math.cos(t)) * x @ x


X, Y, Z = np.eye(3)


def eul(r):
    return rot(Z, r[2]) @ rot(Y, r[1]) @ rot(X, r[0])


def unit(a):
    return a / np.linalg.norm(a)


def quat(R):
    t = np.trace(R)
    i = int(np.argmax([t, *np.diag(R)]))
    if i == 0:
        q = v3(1 + t, R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1])
    else:
        a, b, c = i - 1, i % 3, (i + 1) % 3
        q = np.zeros(4)
        q[0], q[1 + a], q[1 + b], q[1 + c] = (
            R[c, b] - R[b, c],
            1 + R[a, a] - R[b, b] - R[c, c],
            R[b, a] + R[a, b],
            R[c, a] + R[a, c],
        )
    return q / np.linalg.norm(q)


def frame(a, b):
    a = unit(a)
    b = unit(b - a * (a @ b))
    return np.stack([a, b, np.cross(a, b)], 1)


# hand shapes: curl of index, middle, little finger, thumb (degrees)
RELAX, FIST, OPEN, POINT = v3(26, 32, 38, 14), v3(88, 88, 88, 55), v3(4, 6, 10, -12), v3(2, 86, 88, 50)
THUMB, SNAP = v3(92, 92, 92, -38), v3(20, 62, 80, 40)

# Base pose = first frame of idle: weight on the right leg, hips pushed out, shoulders counter-tilted.
# arm: elevation, azimuth (0 side, 90 front), elbow, twist (+ turns the forearm out/up), pronation
# foot: x, y, z offset, pitch (+ heel up, - toe up), yaw (+ toes out); knee: how far the knees point outwards
BASE = dict(
    root=v3(0, 0, 0, 0, 0, 0),
    hips=v3(-0.034, -0.012, -0.016, -4, 5, -5),
    spine=v3(1, -5, 2),
    chest=v3(4, -5, 4),
    neck=v3(6, 2, 0),
    head=v3(-7, 6, 5),
    jaw=v3(0),
    eye=v3(0, 0),
    lid=v3(0, 0),
    brow=v3(0, 0, 4, 0),
    armL=v3(20, -12, 58, -30, 0),
    armR=v3(13, 6, 26, -8, 0),
    handL=v3(8, 0),
    handR=v3(10, 0),
    clavL=v3(0, 0),
    clavR=v3(0, 0),
    fingL=v3(30, 36, 42, 5),
    fingR=RELAX,
    footL=v3(0.060, -0.050, 0, 0, 20),
    footR=v3(-0.004, 0.012, 0, 0, 10),
    knee=v3(12, 6),
    tail=v3(4, 0),
    tailup=v3(0),
    board=v3(0, 0, 0),
    pivot=v3(0, 0, 0.95),
    piv=v3(0),
    shades=v3(0),
)


class Rig:
    def __init__(s, bones, ax):
        s.names = [b[0] for b in bones]
        s.H = {b[0]: b[1] for b in bones}
        s.par = {b[0]: s.names[b[2]] if b[2] >= 0 else None for b in bones}
        s.U, s.V, s.N = ax["U"], ax["V"], ax["N"]

    def arm(s, c):
        """Upper arm orientation in chest space for the left side."""
        e, a, b, t, p = c
        side = v3(math.cos(a * DEG), -math.sin(a * DEG), 0)
        d = v3(0, 0, -1) * math.cos(e * DEG) + side * math.sin(e * DEG)
        f = rot(np.cross(v3(0, 0, -1), side), e) @ v3(0, -1, 0)
        f = rot(d, -t) @ f
        return frame(d, f) @ frame(s.U, s.V).T, rot(s.N, b) @ rot(s.U, p * 0.5)

    def lift(s, c, cl):
        return max(0, c[0] - 50) * 0.20 + cl[0]

    def wrist(s, c, cl=(0, 0)):
        A, B = s.arm(c)
        H = s.H
        C = rot(Y, -s.lift(c, cl)) @ rot(Z, -cl[1])
        return (
            H["clav.L"]
            + C @ (H["arm.L"] - H["clav.L"])
            + A @ (H["fore.L"] - H["arm.L"] + B @ (H["hand.L"] - H["fore.L"]))
        )

    def reach(s, target, t, p=0, start=(50, 60, 90)):
        """Arm angles that bring the wrist to target (chest space, left side)."""
        q = np.array(start, float)
        f = lambda q: s.wrist(v3(q[0], q[1], q[2], t, p)) - target
        for _ in range(60):
            r = f(q)
            J = np.stack([(f(q + np.eye(3)[i] * 0.1) - r) / 0.1 for i in range(3)], 1)
            q = q - np.clip(np.linalg.solve(J.T @ J + 1e-7 * np.eye(3), J.T @ r), -12, 12)
            q[2] = np.clip(q[2], 5, 140)
        return v3(q[0], q[1], q[2], t, p), np.linalg.norm(f(q))

    def elbow(s, c):
        H = s.H
        C = rot(Y, -s.lift(c, (0, 0)))
        return H["clav.L"] + C @ (H["arm.L"] - H["clav.L"]) + s.arm(c)[0] @ (H["fore.L"] - H["arm.L"])

    def pose_arm(s, target, elbow, p=0):
        """Like reach(), but picks the twist and solution branch whose elbow ends up closest to elbow."""
        best = None
        for t in range(-90, 121, 15):
            for st in ((40, 20, 90), (80, 60, 90), (40, 90, 110), (30, -30, 80)):
                c, e = s.reach(target, t, p, st)
                if e > 0.004 or not -60 < c[0] < 170 or abs(c[1]) > 130:
                    continue
                m = np.linalg.norm(s.elbow(c) - elbow)
                if best is None or m < best[0]:
                    best = (m, c)
        print("ARM", np.round(best[1]), "elbow off by %.0f mm" % (best[0] * 1000))
        return best[1]

    def solve(s, c, sec=None):
        """Local rotation per bone, plus translations and world positions."""
        H, L, T = s.H, {}, {}
        sec = sec or {}
        L["root"] = eul(c["root"][3:])
        T["root"] = c["root"][:3] + c["piv"][0] * (c["pivot"] - L["root"] @ c["pivot"])
        L["board"] = eul(c["board"])
        L["hips"] = eul(c["hips"][3:])
        T["hips"] = c["hips"][:3]
        for n in ("spine", "chest", "neck", "head"):
            L[n] = eul(c[n] + sec.get(n, 0))
        L["jaw"] = rot(X, c["jaw"][0])
        kroko_gestures.face(c, L, T)
        for i in range(5):
            p, y = sec.get("tail", np.zeros((5, 2)))[i]
            L["tail.%d" % (i + 1)] = rot(Z, y + c["tail"][0] * (1 - 0.1 * i)) @ rot(
                X, p + c["tail"][1] * (i < 2) + c["tailup"][0] * (i > 1)
            )
        for i, k in enumerate(("L", "R")):
            m = (lambda R: R) if i == 0 else (lambda R: MIR @ R @ MIR)
            a, cl, h, f = c["arm" + k], c["clav" + k], c["hand" + k], c["fing" + k]
            A, B = s.arm(a)
            C = rot(Y, -s.lift(a, cl)) @ rot(Z, -cl[1])
            L["clav." + k], L["arm." + k], L["fore." + k] = m(C), m(C.T @ A), m(B)
            L["hand." + k] = m(rot(s.U, a[4] * 0.5) @ rot(-s.V, h[0]) @ rot(s.N, h[1]))
            for j, n in enumerate(("idx", "mid", "pin")):
                L[n + "1." + k] = m(rot(s.N, (6, 0, -8)[j] * max(0, 1 - f[j] / 40)) @ rot(-s.V, f[j]))
                L[n + "2." + k] = m(rot(-s.V, f[j] * 1.05))
            tx = unit(-s.N * 0.7 - s.V * 0.6)
            L["thb1." + k] = m(rot(tx, f[3] * 0.7))
            L["thb2." + k] = m(rot(tx, f[3] * 0.7))
            L["lid." + k] = rot(X, c["lid"][i])
            L["eye." + k] = rot(Z, c["eye"][0]) @ rot(X, -c["eye"][1])
            L["brow." + k] = m(rot(Y, c["brow"][i * 2 + 1]))
            T["brow." + k] = v3(0, 0, c["brow"][i * 2] * 0.001)
            # leg: two-bone inverse kinematics in root space
            sg = 1 - 2 * i
            x, y, z, pt, yw = c["foot" + k]
            Rf = rot(Z, sg * yw)
            an = H["foot." + k]
            ground = v3(an[0], an[1], 0)
            piv = v3(0, -0.232 if pt > 0 else 0.075, 0)
            Rp = rot(X, pt)
            ank = ground + v3(x, y, z) + Rf @ (piv + Rp @ (v3(0, 0, an[2]) - piv))
            Rfoot = Rf @ Rp
            hw = L["hips"]
            h0 = H["hips"] + T["hips"] + hw @ (H["leg." + k] - H["hips"])
            l1, l2 = H["shin." + k] - H["leg." + k], H["foot." + k] - H["shin." + k]
            a1, b1 = np.linalg.norm(l1), np.linalg.norm(l2)
            D = ank - h0
            dist = np.linalg.norm(D)
            s.reachmiss = max(getattr(s, "reachmiss", 0), dist - (a1 + b1))
            cc = min(dist, (a1 + b1) * 0.9995)
            u = D / dist
            po = rot(Z, sg * (c["knee"][i] + yw * 0.4) + 0.5 * c["hips"][5]) @ v3(0, -1, 0)
            po = unit(po - u * (po @ u))
            q = (a1 * a1 - b1 * b1 + cc * cc) / (2 * cc)
            kn = h0 + u * q + po * math.sqrt(max(0, a1 * a1 - q * q))
            R1 = frame(kn - h0, po) @ frame(l1, v3(0, -1, 0)).T
            R2 = frame(h0 + u * cc - kn, po) @ frame(l2, v3(0, -1, 0)).T
            L["leg." + k], L["shin." + k], L["foot." + k] = hw.T @ R1, R1.T @ R2, R2.T @ Rfoot
            th = R1 @ v3(0, 0, -1)
            lift = math.degrees(math.atan2(-th[1], max(0.05, -th[2])))
            cs = sec.get("coat", np.zeros((2, 2)))[i]
            L["coat." + k] = rot(X, -max(0, lift - 24) * 0.75 + cs[0]) @ rot(Y, cs[1] - sg * max(0, lift - 35) * 0.12)
        return L, T

    def world(s, L, T):
        R, P = {}, {}
        for n in s.names:
            p = s.par[n]
            t = T.get(n, 0)
            if p is None:
                R[n], P[n] = L[n], s.H[n] + t
            else:
                R[n], P[n] = R[p] @ L[n], P[p] + R[p] @ (s.H[n] - s.H[p] + t)
        return R, P


def key(t, *ks):
    """Eased curve through (time, value) keys. Values are numbers or arrays."""
    ts = [k[0] for k in ks]
    vs = np.array([np.atleast_1d(np.asarray(k[1], float)) for k in ks])
    return np.array([float(cv(np.array([t]), ts, vs[:, i])[0]) for i in range(vs.shape[1])])


def S(t, period, phase=0.0):
    return math.sin(TAU * (t / period + phase))


def blink(t, *at):
    return max([0] + [math.sin(math.pi * (t - a) / 0.17) for a in at if a < t < a + 0.17]) * 42


def clips(rig):
    B = BASE
    d = lambda n, *x: B[n] + v3(*x)  # offset from the base pose
    chin = rig.pose_arm(v3(0.030, -0.330, 1.485), v3(0.27, -0.20, 1.17), 20)
    belly = rig.pose_arm(v3(0.035, -0.215, 1.14), v3(0.33, -0.06, 1.13), -20)
    temple = rig.pose_arm(v3(0.222, -0.268, 1.742), v3(0.40, -0.20, 1.44), -20)
    B["armL"] = rig.pose_arm(v3(0.250, -0.045, 0.955), v3(0.40, 0.10, 1.13))

    def idle(t):  # 6 s: breathing, slow weight shift, a look to the side, a cool nod, tail life
        br = S(t, 3, -0.25) * 0.5 + 0.5
        w = S(t, 6)
        look = key(t, (0, [0]), (1.5, [0]), (1.85, [1]), (3.1, [1]), (3.5, [0]), (6, [0]))[0]
        nod = key(t, (0, [0]), (4.2, [0]), (4.4, [-5]), (4.62, [8]), (4.95, [0]), (6, [0]))[0]
        return dict(
            hips=d("hips", -0.006 * w, 0, -0.006 * br, 0, 1.0 * w, 1.2 * w),
            spine=d("spine", 1.2 * br, -0.8 * w, 0),
            chest=d("chest", -2.4 * br, -0.8 * w, 5 * look),
            head=d("head", 1.4 * br + nod, 2 * w - 5 * look, 20 * look),
            neck=d("neck", nod * 0.4, 0, 8 * look),
            eye=v3(13 * key(t, (0, [0]), (1.45, [0]), (1.6, [1]), (3.05, [1]), (3.2, [0]), (6, [0]))[0], 0),
            clavL=v3(1.6 * br, 0),
            clavR=v3(1.6 * br, 0),
            armR=d("armR", 1.5 * br + 1.2 * w, 3 * w, 4 * br, 0, 0),
            handR=d("handR", 4 * S(t, 6), 0),
            fingR=RELAX
            + v3(7, 10, 12, 0)
            * key(t, (0, [0]), (2.2, [0]), (2.45, [1]), (2.7, [0]), (2.95, [1]), (3.3, [0]), (6, [0]))[0],
            brow=v3(0, 0, 4 + 5 * look, -3 * look),
            lid=v3(1, 1) * (blink(t, 1.42, 5.05) - 5 * look),
            tail=d("tail", 7 * S(t, 3), 0),
        )

    def wave(t):  # 2.4 s: small dip, arm sweeps up, three relaxed waves, casual drop
        up = [
            (0, B["armR"]),
            (0.16, B["armR"] + v3(-6, 0, 10, 0, 0)),
            (0.52, v3(98, 24, 62, 84, 0)),
            (1.7, v3(96, 24, 66, 84, 0)),
            (2.12, B["armR"] + v3(-3, 4, 6, 0, 0)),
            (2.4, B["armR"]),
        ]
        g = sstep(t, 0.38, 0.6) * sstep(t, 1.78, 1.55)
        w = S(t - 0.45, 0.40)
        e = sstep(t, 0.1, 0.5) * sstep(t, 2.2, 1.7)
        a = key(t, *up)
        a[2] += 20 * w * g
        a[0] += 2 * w * g
        return dict(
            armR=a,
            handR=key(
                t, (0, B["handR"]), (0.35, [30, 0]), (0.6, [0, 0]), (1.7, [0, 0]), (2.0, [24, 0]), (2.4, B["handR"])
            )
            + v3(0, 20 * S(t - 0.53, 0.40) * g),
            fingR=key(t, (0, RELAX), (0.5, OPEN), (1.75, OPEN), (2.4, RELAX)),
            hips=d(
                "hips",
                -0.012 * e,
                0,
                key(t, (0, [0]), (0.18, [-0.016]), (0.5, [0.0]), (2.0, [0]), (2.2, [-0.008]), (2.4, [0]))[0],
                0,
                2 * e,
                0,
            ),
            spine=d("spine", 0, -4 * e, -3 * e),
            chest=d("chest", -3 * e, -3 * e, -6 * e),
            head=key(
                t,
                (0, B["head"]),
                (0.18, B["head"] + v3(5, 0, 0)),
                (0.55, B["head"] + v3(-5, -11, -5)),
                (0.9, B["head"] + v3(-1, -9, -5)),
                (1.7, B["head"] + v3(-3, -9, -5)),
                (2.4, B["head"]),
            ),
            jaw=v3(8 * e),
            lid=v3(1, 1) * (-4 * e + blink(t, 0.12)),
            brow=v3(5 * e, 0, 4 + 5 * e, -4 * e),
            tail=d("tail", 6 * e * S(t, 0.8), 0),
        )

    def correct(t):  # 1.7 s: thumbs-up with a sharp nod
        th = [
            (0, B["armR"]),
            (0.15, B["armR"] + v3(0, -20, 22, 0, 0)),
            (0.42, v3(50, 72, 84, 6, 0)),
            (0.55, v3(44, 72, 90, 4, 0)),
            (1.15, v3(45, 72, 88, 4, 0)),
            (1.7, B["armR"]),
        ]
        e = sstep(t, 0.1, 0.4) * sstep(t, 1.6, 1.15)
        return dict(
            armR=key(t, *th),
            handR=key(t, (0, B["handR"]), (0.42, [-6, 6]), (0.56, [4, -4]), (1.15, [0, 0]), (1.7, B["handR"])),
            fingR=key(t, (0, RELAX), (0.25, FIST), (0.42, THUMB), (1.2, THUMB), (1.7, RELAX)),
            hips=d(
                "hips",
                0.010 * e,
                -0.01 * e,
                key(t, (0, [0]), (0.16, [-0.024]), (0.42, [0.0]), (0.56, [-0.012]), (0.8, [0]), (1.7, [0]))[0],
                0,
                -2 * e,
                -4 * e,
            ),
            chest=d("chest", -2 * e, 3 * e, 9 * e),
            spine=d("spine", 0, 2 * e, 4 * e),
            head=key(
                t,
                (0, B["head"]),
                (0.2, B["head"] + v3(-9, 0, 0)),
                (0.46, B["head"] + v3(11, 5, -6)),
                (0.68, B["head"] + v3(-3, 6, -8)),
                (1.15, B["head"] + v3(-1, 6, -8)),
                (1.7, B["head"]),
            ),
            lid=v3(-3 * e, key(t, (0, [0]), (0.62, [0]), (0.72, [40]), (0.92, [40]), (1.05, [0]), (1.7, [0]))[0]),
            brow=v3(6 * e, 0, 4, 0),
            jaw=v3(5 * e),
            clavR=v3(4 * e, 8 * e),
        )

    def wrong(t):  # 2.2 s: shrug, small head shake, wave it off
        e = key(t, (0, [0]), (0.14, [-0.12]), (0.48, [1.06]), (0.62, [1]), (1.02, [1]), (1.36, [0]), (2.2, [0]))[0]
        fl = key(t, (0, [0]), (1.05, [0]), (1.30, [1]), (1.48, [1.05]), (1.62, [0.9]), (2.05, [0]), (2.2, [0]))[0]
        L = B["armL"] + (v3(26, 26, 88, 40, -80) - B["armL"]) * e
        R = B["armR"] + (v3(26, 26, 88, 40, -80) - B["armR"]) * e + (v3(58, 60, 58, 20, 40) - B["armR"]) * fl
        return dict(
            armL=L,
            armR=R,
            clavL=v3(13 * max(0, e), 0),
            clavR=v3(13 * max(0, e), 0),
            handL=B["handL"] + (v3(-22, -8) - B["handL"]) * max(e, 0),
            handR=key(
                t,
                (0, B["handR"]),
                (0.5, [-22, -8]),
                (1.02, [-22, -8]),
                (1.22, [52, 0]),
                (1.46, [-34, 0]),
                (1.66, [6, 0]),
                (2.2, B["handR"]),
            ),
            fingL=B["fingL"] + (OPEN + v3(8, 8, 8, 0) - B["fingL"]) * max(e, 0),
            fingR=RELAX + (OPEN + v3(8, 8, 8, 0) - RELAX) * min(1, max(e, 0) + fl * 0.8),
            head=B["head"]
            + v3(4 * e, 9 * e - 4 * fl, 9 * S(t - 0.5, 0.52) * sstep(t, 0.45, 0.6) * sstep(t, 1.2, 1.0) - 8 * fl),
            hips=d("hips", 0.008 * e, 0, -0.012 * e, 0, 0, 0),
            chest=d("chest", -3 * e, 2 * e, -5 * fl),
            brow=v3(8 * e, -5 * e, 4 + 8 * e, -5 * e),
            lid=v3(1, 1) * (3 * e + 6 * fl + blink(t, 1.12)),
            jaw=v3(3 * e + 6 * fl),
            eye=v3(-8 * fl, 0),
            tail=d("tail", 6 * fl, 0),
        )

    def think(t):  # loop 4 s: hand at the chin, eyes wander, foot taps twice
        tap = sum(key(t, (0, [0]), (a, [0]), (a + 0.12, [1]), (a + 0.24, [0]), (4, [0]))[0] for a in (2.3, 2.62))
        w = S(t, 4)
        ch = chin + v3(1.2 * w, 0, 2.0 * S(t, 2), 0, 0)
        return dict(
            armR=ch,
            armL=belly + v3(0, 0, 0.8 * S(t, 4, 0.2), 0, 0),
            handR=v3(-18 + 3 * w, 10),
            handL=v3(4, 0),
            fingR=v3(38, 50, 60, 6) + v3(12, 8, 4, 0) * S(t, 1.0) * sstep(t, 0.3, 0.6) * sstep(t, 1.9, 1.5),
            fingL=v3(30, 34, 38, 10),
            hips=d("hips", -0.004 * w, 0, -0.004 + 0.003 * S(t, 2), 0, 0, 1.5 * w),
            spine=v3(3, -3, 2),
            chest=v3(5 - 1.2 * S(t, 2), -2, 3),
            neck=v3(4, 2, 0),
            head=v3(-9 + 1.5 * S(t, 2, 0.15), 9 + 2 * w, 9 + 5 * w),
            eye=key(
                t,
                (0, [14, 11]),
                (1.1, [14, 11]),
                (1.24, [-12, 12]),
                (2.2, [-12, 12]),
                (2.32, [3, 14]),
                (3.5, [3, 14]),
                (3.64, [14, 11]),
                (4, [14, 11]),
            ),
            lid=v3(1, 1) * (3 + blink(t, 1.09, 3.5)),
            brow=v3(9, -6, -3, 5),
            footL=B["footL"] + v3(0, 0, 0, -15 * tap, 0),
            tail=d("tail", 8 * S(t, 4, 0.1), 0),
            tailup=v3(5 + 6 * S(t, 2)),
        )

    def run(t):  # loop .64 s
        P = 0.64
        o = {}
        w = S(t, P)

        def foot(ph):
            u = (t / P + ph) % 1
            if u < 0.40:
                k = u / 0.40
                return (
                    -0.25 + 0.50 * k,
                    0,
                    -14 * (1 - k * 4) if k < 0.25 else (0 if k < 0.55 else 52 * ((k - 0.55) / 0.45) ** 1.5),
                )
            k = (u - 0.40) / 0.60
            y, z, p = key(
                k,
                (0, [0.25, 0.0, 52]),
                (0.28, [0.27, 0.20, 74]),
                (0.62, [-0.14, 0.20, 26]),
                (0.86, [-0.32, 0.07, -16]),
                (1, [-0.25, 0, -14]),
            )
            return y, z, p

        for k, ph, x in (("L", 0, -0.045), ("R", 0.5, 0.045)):
            y, z, p = foot(ph)
            o["foot" + k] = v3(x, y, z, p, 4)
        bob = -math.cos(TAU * 2 * (t / P - 0.20))
        yaw = math.cos(TAU * (t / P - 0.03))

        def arm(s):
            f = s * yaw
            return v3(8 + 42 * f if f > 0 else 8 + 50 * f, 82, 88 + 16 * f, -14, 0)

        o.update(
            hips=v3(0, -0.02, -0.062 + 0.030 * bob, 8, 3.5 * w, 9 * yaw),
            spine=v3(5, -2 * w, -7 * yaw),
            chest=v3(5, -2 * w, -11 * yaw),
            neck=v3(-4, 0, 4 * yaw),
            head=v3(-9 + 2.5 * S(t, P / 2, 0.1), 0, 5 * yaw),
            armL=arm(-1),
            armR=arm(1),
            handL=v3(8, 0),
            handR=v3(8, 0),
            fingL=v3(70, 74, 78, 38),
            fingR=v3(70, 74, 78, 38),
            jaw=v3(4 + 2 * bob),
            lid=v3(4, 4),
            brow=v3(0, 4, 0, 4),
            clavL=v3(3, -6 * yaw),
            clavR=v3(3, 6 * yaw),
            knee=v3(4, 4),
            tail=v3(-6 * yaw, 6),
            tailup=v3(5 * bob),
        )
        return o

    def surf(t):  # loop 4 s: low stance, long carve to each side, nose of the board towards +X
        c = S(t, 4)
        c2 = S(t, 4, -0.06)
        c3 = S(t, 4, -0.11)
        lo = abs(c) ** 1.5
        pump = S(t, 2, 0.1)
        z = -0.165 - 0.055 * lo + 0.012 * pump
        return dict(
            root=v3(0, 0.02 * c, 0.018 * pump, 13 * c, 0, 6 * S(t, 4, -0.2)),
            board=v3(0, -2.5 * pump - 2, 0),
            hips=v3(0.02 + 0.015 * pump, 0.035 - 0.075 * c2, z, 14 - 9 * c, 2, 34),
            spine=v3(8, -2, 12 + 5 * c3),
            chest=v3(6 - 5 * c, -5 * c3, 16 + 8 * c3),
            neck=v3(-6, 0, 6),
            head=v3(-13 - 4 * c2, -6 - 5 * c2, 14 - 6 * c3),
            armL=v3(72 - 14 * c2, 22 + 10 * c3, 26 + 6 * pump, 10, -10),
            armR=v3(78 + 18 * c2, -14 + 12 * c3, 40 - 8 * pump, 42, -20),
            handL=v3(-10 - 8 * c3, 0),
            handR=v3(-16 + 10 * c3, 0),
            fingL=v3(8, 12, 18, -10),
            fingR=v3(10, 14, 18, -12),
            footL=v3(0.165, -0.035, 0, 0, 38),
            footR=v3(-0.155, 0.035, 0, 0, 6),
            knee=v3(10, 16),
            jaw=v3(6 + 3 * lo),
            lid=v3(3, 3),
            brow=v3(0, 3, 5, -2),
            tail=v3(-12 - 16 * c3, 8),
            tailup=v3(7),
            clavL=v3(2, 0),
            clavR=v3(4, 0),
        )

    def dance(t):  # loop 6 s = 12 beats at 120 bpm: four step-touches with snaps, turn, six moonwalk beats, spin out
        b = t * 2
        o = {}
        A = 4.0
        mw = sstep(b, 3.7, 4.7) * sstep(b, 11.0, 10.4)  # moonwalk share
        yaw = key(
            b,
            (0, [0]),
            (3.6, [0]),
            (3.85, [6]),
            (4.7, [-78]),
            (10.3, [-78]),
            (10.55, [-86]),
            (11.7, [-360]),
            (12, [-360]),
        )[0]
        dip = 0.5 - 0.5 * math.cos(TAU * b)  # 0 on the beat, 1 on the off-beat
        side = key(
            b,
            (0, [1]),
            (0.35, [1]),
            (1, [-1]),
            (1.35, [-1]),
            (2, [1]),
            (2.35, [1]),
            (3, [-1]),
            (3.35, [-1]),
            (4, [0]),
            (11, [0]),
            (11.75, [1]),
            (12, [1]),
        )[0]
        st = 1 - mw

        # step-touch: the free foot closes and taps on every beat
        def touch(sg):
            x = key(
                b,
                *[
                    (q, [v])
                    for q, v in (
                        (0, 1),
                        (0.1, 1),
                        (0.9, -1),
                        (1.1, -1),
                        (1.9, 1),
                        (2.1, 1),
                        (2.9, -1),
                        (3.1, -1),
                        (3.8, 0),
                        (11.2, 0),
                        (11.8, 1),
                        (12, 1),
                    )
                ]
            )[0]
            free = max(0, -x * sg)
            mv = sum(math.sin(math.pi * np.clip((b - q) / 0.8, 0, 1)) for q in (0.1, 1.1, 2.1))
            return v3(
                0.055 * sg + 0.075 * x + (-0.055 * sg) * free,
                -0.02 * sg * 0 - 0.055 * free,
                0.045 * mv * (1 if x * sg < 0.6 else 0.25),
                24 * free,
                16,
            )

        def moon(ph):
            u = (b - 4.5 + ph) % 2
            if u < 1:
                k = sstep(u, 0.05, 0.92)
                return v3(0, -0.13 + 0.26 * k, 0, 0, 3)  # flat foot glides back
            k = u - 1
            p = sstep(k, 0, 0.16) * sstep(k, 1.0, 0.72)
            return v3(0, 0.13 - 0.26 * sstep(k, 0.12, 0.96), 0, 48 * p, 3)

        fl, fr = touch(1), touch(-1)
        ml, mr = moon(0) + v3(-0.04, 0, 0, 0, 0), moon(1) + v3(0.04, 0, 0, 0, 0)
        hop = math.sin(math.pi * np.clip((b - 10.7) / 0.8, 0, 1)) if 10.7 < b < 11.5 else 0
        ll, rr = fl * st + ml * mw, fr * st + mr * mw
        ll[2] += 0.03 * hop
        rr[2] += 0.05 * hop
        o["footL"], o["footR"] = ll, rr
        snap = sum(math.exp(-(((b - q) / 0.10) ** 2)) for q in (0, 1, 2, 3, 12))
        sway = key(
            b,
            (0, [1]),
            (0.5, [0.2]),
            (1, [-1]),
            (1.5, [-0.2]),
            (2, [1]),
            (2.5, [0.2]),
            (3, [-1]),
            (3.6, [0]),
            (11.2, [0]),
            (12, [1]),
        )[0]
        g = math.sin(math.pi * b)  # moonwalk body groove, two-beat period
        o["root"] = v3(0, 0, 0.03 * hop, 0, 0, yaw)
        o["hips"] = v3(
            0.062 * side * st,
            -0.01,
            -0.040 - 0.034 * dip * st - 0.012 * dip * mw,
            -3 + 7 * mw,
            6 * sway * st,
            10 * sway * st + 5 * g * mw,
        )
        o["spine"] = v3(3 + 3 * mw, -6 * sway * st, -6 * sway * st - 4 * g * mw)
        o["chest"] = v3(4 - 5 * dip * st + 4 * mw, -9 * sway * st, -14 * sway * st - 8 * g * mw)
        o["neck"] = v3(4 + 4 * dip * st - 2 * mw, 0, 0)
        o["head"] = v3(
            -8 + 6 * dip * st - 2 * mw + 5 * (0.5 - 0.5 * math.cos(TAU * b)) * mw,
            8 * sway * st,
            10 * sway * st + 34 * mw * sstep(b, 4.6, 5.4) * sstep(b, 10.2, 9.6),
        )
        lo_ = v3(24, 40, 78, -10, -20)
        hi = v3(66, 52, 98, 34, -10)
        k = 0.5 + 0.5 * sway
        o["armL"] = (lo_ + (hi - lo_) * k) * st + v3(16 + 26 * g, 78, 46 + 12 * g, -6, 0) * mw
        o["armR"] = (lo_ + (hi - lo_) * (1 - k)) * st + v3(16 - 26 * g, 78, 46 - 12 * g, -6, 0) * mw
        o["fingL"] = (SNAP + (v3(4, 78, 82, -8) - SNAP) * min(1, snap)) * st + RELAX * mw
        o["fingR"] = o["fingL"].copy()
        o["handL"] = v3(-12 + 26 * snap, 0) * st + v3(6, 0) * mw
        o["handR"] = o["handL"].copy()
        o.update(
            clavL=v3(5 * dip * mw + 8 * max(0, sway) * st, 0),
            clavR=v3(5 * dip * mw + 8 * max(0, -sway) * st, 0),
            jaw=v3(4 + 3 * dip),
            lid=v3(1, 1) * (3 + blink(b / 2, 1.9, 4.7)),
            brow=v3(3 + 3 * k, 0, 4 + 3 * (1 - k), 0),
            knee=v3(12 * st + 3, 12 * st + 3),
            tail=v3(-10 * sway * st, 3),
            eye=v3(8 * mw, 0),
        )
        return o

    def cheer1(t):  # 2.0 s: wind-up, full turn in the air, fist pump
        T0, T1 = 0.46, 1.02
        u = np.clip((t - T0) / (T1 - T0), 0, 1)
        air = 4 * u * (1 - u)
        e = sstep(t, 0.38, 0.62) * sstep(t, 1.85, 1.45)
        yaw = key(t, (0, [0]), (0.36, [-26]), (0.5, [10]), (1.0, [350]), (1.12, [362]), (1.3, [360]), (2, [360]))[0]
        z = key(
            t,
            (0, [0]),
            (0.34, [-0.175]),
            (0.47, [0.010]),
            (0.95, [0.0]),
            (1.14, [-0.150]),
            (1.42, [0.004]),
            (1.62, [-0.006]),
            (2, [0]),
        )[0]
        tuck = air
        pl = sstep(t, 0.3, 0.5) * sstep(t, 1.7, 1.45)
        L0, R0 = B["footL"], B["footR"]
        fist = [
            (0, B["armR"]),
            (0.34, v3(-34, 70, 60, -10, 0)),
            (0.60, v3(150, 38, 34, 40, 0)),
            (1.0, v3(148, 40, 40, 40, 0)),
            (1.18, v3(96, 62, 104, 30, 0)),
            (1.42, v3(140, 40, 40, 34, 0)),
            (1.55, v3(136, 42, 46, 34, 0)),
            (2.0, B["armR"]),
        ]
        return dict(
            root=v3(0, 0, 0.46 * air, 0, 0, yaw),
            hips=v3(
                B["hips"][0] * (1 - pl),
                -0.012 + 0.03 * sstep(-z, 0, 0.17),
                -0.016 + z,
                -4 + 26 * sstep(-z, 0, 0.17),
                5 * (1 - pl),
                -5 * (1 - pl),
            ),
            spine=B["spine"] * (1 - pl) + v3(9 * sstep(-z, 0, 0.17), 0, 0),
            chest=B["chest"] * (1 - pl) + v3(-9 * air, 0, 0),
            head=key(
                t,
                (0, B["head"]),
                (0.34, [2, 0, 24]),
                (0.55, [-14, 0, 30]),
                (0.95, [-12, 0, -14]),
                (1.15, [6, 0, 0]),
                (1.4, [-12, 6, 3]),
                (2, B["head"]),
            ),
            armR=key(t, *fist),
            fingR=key(t, (0, RELAX), (0.3, FIST), (1.55, FIST), (2, RELAX)),
            handR=key(t, (0, B["handR"]), (0.4, [0, 0]), (1.6, [0, 0]), (2, B["handR"])),
            armL=key(
                t,
                (0, B["armL"]),
                (0.34, v3(-30, 70, 50, -10, 0)),
                (0.62, v3(62, -10, 70, 20, 0)),
                (1.0, v3(58, 0, 74, 10, 0)),
                (1.2, v3(40, 20, 84, 0, 0)),
                (1.45, v3(24, 20, 92, -8, 0)),
                (2, B["armL"]),
            ),
            fingL=key(t, (0, B["fingL"]), (0.3, FIST), (1.5, FIST), (2, B["fingL"])),
            footL=L0 * (1 - pl * 0.5) + v3(0.02 * pl, 0.05 * tuck, 0.10 * tuck, 34 * tuck, 0),
            footR=R0 * (1 - pl * 0.5) + v3(-0.03 * pl, 0.12 * tuck, 0.17 * tuck, 52 * tuck, 0),
            jaw=v3(16 * e),
            lid=v3(1, 1) * (-5 * e + blink(t, 0.3)),
            brow=v3(8 * e, 0, 4 + 6 * e, 0),
            tailup=v3(10 * air),
            knee=B["knee"],
        )

    def cheer2(t):  # 2.2 s: backflip with a clean landing and open arms
        T0, T1 = 0.52, 1.18
        u = np.clip((t - T0) / (T1 - T0), 0, 1)
        air = 4 * u * (1 - u)
        flip = key(t, (0, [0]), (0.5, [0]), (0.62, [-30]), (1.08, [-338]), (1.2, [-360]), (2.2, [-360]))[0]
        tk = key(t, (0, [0]), (0.56, [0]), (0.76, [1]), (0.94, [1]), (1.13, [0]), (2.2, [0]))[0]
        z = key(
            t, (0, [0]), (0.38, [-0.21]), (0.54, [0.010]), (1.1, [-0.01]), (1.34, [-0.20]), (1.66, [0.004]), (2.2, [0])
        )[0]
        q = sstep(-z, 0, 0.2)
        pl = sstep(t, 0.28, 0.5) * sstep(t, 2.05, 1.6)
        e = sstep(t, 1.2, 1.5) * sstep(t, 2.1, 1.75)
        sw = [(0, 0), (0.38, -52), (0.60, 158), (0.78, 74), (0.95, 70), (1.12, 96), (1.34, 62)]
        arm = lambda b0: key(
            t,
            (0, b0),
            (0.36, v3(-52, 80, 18, 0, 0)),
            (0.60, v3(160, 74, 14, 0, 0)),
            (0.80, v3(66, 74, 84, 0, 0)),
            (0.96, v3(66, 74, 84, 0, 0)),
            (1.14, v3(84, 30, 24, 0, 0)),
            (1.34, v3(58, 40, 40, 0, 0)),
            (1.62, v3(100, 14, 34, 60, -40)),
            (1.76, v3(97, 14, 38, 60, -40)),
            (2.2, b0),
        )
        ft = lambda b0, sg: b0 * (1 - 0.5 * pl) + v3(0.03 * sg * pl, -0.10 * tk, 0.36 * tk, 20 * tk, 0)
        return dict(
            root=v3(0, 0, 0.62 * air, flip, 0, 0),
            piv=v3(1),
            hips=v3(
                B["hips"][0] * (1 - pl),
                -0.012 + 0.06 * q,
                -0.016 + z,
                -4 + 32 * q + 26 * tk,
                5 * (1 - pl),
                -5 * (1 - pl),
            ),
            spine=B["spine"] * (1 - pl) + v3(10 * q + 14 * tk, 0, 0),
            chest=B["chest"] * (1 - pl) + v3(6 * q + 12 * tk - 10 * e, 0, 0),
            neck=B["neck"] * (1 - pl) + v3(6 * tk, 0, 0),
            head=key(
                t,
                (0, B["head"]),
                (0.38, [-16, 0, 0]),
                (0.60, [-24, 0, 0]),
                (0.85, [16, 0, 0]),
                (1.14, [-10, 0, 0]),
                (1.36, [-14, 0, 0]),
                (1.65, [-12, 7, 6]),
                (2.2, B["head"]),
            ),
            armL=arm(B["armL"]),
            armR=arm(B["armR"]),
            handL=key(t, (0, B["handL"]), (0.4, [0, 0]), (1.4, [0, 0]), (1.65, [-26, 0]), (2.2, B["handL"])),
            handR=key(t, (0, B["handR"]), (0.4, [0, 0]), (1.4, [0, 0]), (1.65, [-26, 0]), (2.2, B["handR"])),
            fingL=key(t, (0, B["fingL"]), (0.4, OPEN), (0.8, FIST * 0.8), (1.2, OPEN), (1.75, OPEN), (2.2, B["fingL"])),
            fingR=key(t, (0, RELAX), (0.4, OPEN), (0.8, FIST * 0.8), (1.2, OPEN), (1.75, OPEN), (2.2, RELAX)),
            footL=ft(B["footL"], 1),
            footR=ft(B["footR"], -1),
            jaw=v3(5 * q + 13 * e),
            lid=v3(1, 1) * (blink(t, 1.3) - 4 * e),
            brow=v3(7 * e, 0, 4 + 5 * e, 0),
            tailup=v3(-14 * tk),
            tail=v3(4 * (1 - pl), -10 * tk),
            knee=B["knee"] + v3(6, 6) * pl,
        )

    def cheer3(t):  # 2.6 s: straighten the shades, then point at the player
        up = temple + v3(5, 0, -5, 0, 0)
        pt = v3(82, 74, 10, 4, 40)
        e = sstep(t, 1.05, 1.36) * sstep(t, 2.4, 2.0)
        h = sstep(t, 0.25, 0.5) * sstep(t, 1.15, 0.95)
        return dict(
            armR=key(
                t,
                (0, B["armR"]),
                (0.14, B["armR"] + v3(-5, 0, 6, 0, 0)),
                (0.52, temple),
                (0.70, up),
                (0.86, temple),
                (1.0, temple + v3(4, 0, 8, 0, 0)),
                (1.30, pt + v3(4, 0, -4, 0, 0)),
                (1.44, pt),
                (1.95, pt),
                (2.6, B["armR"]),
            ),
            handR=key(
                t,
                (0, B["handR"]),
                (0.52, [6, -10]),
                (0.70, [-10, -14]),
                (0.86, [4, -10]),
                (1.05, [24, 0]),
                (1.32, [-8, 0]),
                (1.46, [0, 0]),
                (1.95, [0, 0]),
                (2.6, B["handR"]),
            ),
            fingR=key(
                t,
                (0, RELAX),
                (0.45, v3(8, 60, 78, 24)),
                (0.95, v3(8, 60, 78, 24)),
                (1.25, POINT),
                (2.0, POINT),
                (2.6, RELAX),
            ),
            hips=d(
                "hips",
                0.012 * e,
                -0.02 * e,
                key(t, (0, [0]), (0.2, [-0.012]), (0.5, [0]), (1.1, [-0.02]), (1.34, [0]), (2.6, [0]))[0],
                0,
                -2 * e,
                9 * e,
            ),
            spine=d("spine", 0, 2 * e, 4 * e),
            chest=d("chest", 2 * h - 4 * e, 3 * e, 8 * e),
            head=key(
                t,
                (0, B["head"]),
                (0.45, B["head"] + v3(14, -2, -6)),
                (0.70, B["head"] + v3(4, -2, -5)),
                (0.9, B["head"] + v3(8, -2, -5)),
                (1.32, B["head"] + v3(-6, 4, -14)),
                (1.55, B["head"] + v3(-2, 5, -14)),
                (1.75, B["head"] + v3(4, 5, -14)),
                (1.95, B["head"] + v3(-1, 5, -14)),
                (2.6, B["head"]),
            ),
            lid=v3(
                8 * h - 3 * e,
                8 * h + key(t, (0, [0]), (1.5, [0]), (1.6, [40]), (1.8, [40]), (1.92, [0]), (2.6, [0]))[0],
            ),
            brow=v3(7 * e, 0, 4 + 2 * h, 0),
            jaw=v3(7 * e),
            clavR=v3(0, 10 * e),
            footL=B["footL"],
            tail=d("tail", -8 * e, 0),
        )

    def open_(t):  # 2.8 s: grab the lid, heave it open, lean back, arms wide
        g = key(t, (0, [0]), (0.42, [1]), (0.72, [1.05]), (1.12, [0.12]), (1.35, [0]), (2.8, [0]))[0]
        e = sstep(t, 1.08, 1.4) * sstep(t, 2.6, 2.1)
        pl = sstep(t, 0.1, 0.4) * sstep(t, 2.7, 2.2)
        lowL, _ = rig.reach(v3(0.17, -0.40, 0.92), 6, 60, (40, 80, 40))
        hiL, _ = rig.reach(v3(0.19, -0.44, 1.42), 10, 30, (80, 80, 40))
        wide = v3(78, 34, 52, 52, -60)
        arm = lambda b0: key(
            t,
            (0, b0),
            (0.42, lowL),
            (0.72, lowL),
            (1.06, hiL),
            (1.36, wide + v3(6, 0, -8, 0, 0)),
            (1.56, wide),
            (2.05, wide),
            (2.8, b0),
        )
        o = dict(
            hips=v3(
                B["hips"][0] * (1 - pl),
                -0.012 + 0.075 * g,
                -0.016 - 0.19 * max(0, g) - 0.010 * e,
                -4 + 30 * g - 3 * e,
                5 * (1 - pl),
                -5 * (1 - pl),
            ),
            spine=B["spine"] * (1 - pl) + v3(14 * g - 5 * e, 0, 0),
            chest=B["chest"] * (1 - pl) + v3(12 * g - 7 * e, 0, 0),
            neck=v3(6 * (1 - pl), 2 * (1 - pl), 0),
            head=key(
                t,
                (0, B["head"]),
                (0.42, [-22, 0, 0]),
                (0.74, [-16, 0, 0]),
                (1.12, [-6, 0, 0]),
                (1.38, [2, 0, 0]),
                (1.6, [6, 5, 4]),
                (2.05, [5, 6, 5]),
                (2.8, B["head"]),
            ),
            armL=arm(B["armL"]),
            armR=arm(B["armR"]),
            jaw=v3(3 * max(g, 0) + 17 * e),
            lid=v3(1, 1) * (6 * max(0, g) - 7 * e + blink(t, 1.7)),
            brow=v3(11 * e, 0, 4 + 9 * e, 0),
            tailup=v3(8 * e),
            footL=B["footL"] * (1 - 0.4 * pl) + v3(0.02 * pl, 0, 0, 0, 0),
            footR=B["footR"] * (1 - 0.4 * pl) + v3(-0.03 * pl, 0, 0, 0, 0),
        )
        for k in "LR":
            f0 = B["fing" + k]
            o["fing" + k] = key(
                t,
                (0, f0),
                (0.42, v3(40, 44, 48, 10)),
                (1.05, v3(40, 44, 48, 10)),
                (1.36, OPEN),
                (2.05, OPEN),
                (2.8, f0),
            )
            o["hand" + k] = key(
                t,
                (0, B["hand" + k]),
                (0.42, [-20, 0]),
                (0.74, [-20, 0]),
                (1.06, [-30, 0]),
                (1.4, [-18, 0]),
                (2.05, [-14, 0]),
                (2.8, B["hand" + k]),
            )
        return o

    return [
        ("idle", 6, idle, 1),
        ("wave", 2.4, wave, 0),
        ("run", 0.64, run, 1),
        ("surf", 4, surf, 1),
        ("think", 4, think, 1),
        ("correct", 1.7, correct, 0),
        ("wrong", 2.2, wrong, 0),
        ("cheer1", 2.0, cheer1, 0),
        ("cheer2", 2.2, cheer2, 0),
        ("cheer3", 2.6, cheer3, 0),
        ("dance", 6, dance, 1),
        ("open", 2.8, open_, 0),
    ]


def secondary(rig, C, dt, loop, offset):
    """Damped springs driven by the motion of the hips: tail, jacket fronts and a little head lag."""
    n = len(C)
    m = n - 1 if loop else n
    pos, yaw, Rs = [], [], []
    for c in C:
        L, T = rig.solve(c)
        R, P = rig.world(L, T)
        pos.append(P["hips"])
        Rs.append(R["hips"])
        f = R["hips"] @ v3(0, 1, 0)
        yaw.append(math.atan2(-f[0], f[1]) if abs(f[2]) < 0.8 else (yaw[-1] if yaw else 0))
    pos, yaw = np.array(pos), np.unwrap(yaw)
    if loop:
        turn = yaw[-1] - yaw[0]
        i = np.arange(m)
        ext = lambda a: (np.roll(a[:m], -1, 0) - 2 * a[:m] + np.roll(a[:m], 1, 0)) / dt**2
        ya = np.concatenate([[yaw[m - 1] - turn], yaw])
        acc, ay = ext(pos), (ya[2:] - 2 * ya[1:-1] + ya[:-2]) / dt**2
    else:
        g = np.concatenate([pos[:1], pos, pos[-1:]])
        acc = (g[2:] - 2 * g[1:-1] + g[:-2]) / dt**2
        y = np.concatenate([yaw[:1], yaw, yaw[-1:]])
        ay = (y[2:] - 2 * y[1:-1] + y[:-2]) / dt**2
    ker = np.array([1, 2, 3, 2, 1]) / 9
    sm = lambda a: (
        sum(k * np.roll(a, j - 2, 0) for j, k in enumerate(ker))
        if loop
        else sum(k * a[np.clip(np.arange(len(a)) + 2 - j, 0, len(a) - 1)] for j, k in enumerate(ker))
    )
    acc, ay = sm(acc), sm(ay)
    loc = np.stack([Rs[i].T @ acc[i] for i in range(m)])
    w = np.array([15, 13, 11.5, 10.5, 10])
    sub = 4
    h = dt / sub
    tp, ty, vp, vy = (np.zeros(5) for _ in range(4))
    cp, vc = np.zeros((2, 2)), np.zeros((2, 2))
    hd, vh = np.zeros(3), np.zeros(3)
    out = []
    for i in range(m * (4 if loop else 1)):
        a = loc[i % m]
        dy = ay[i % m]
        for _ in range(sub):
            fy = np.tanh((120 * a[0] - 11 * math.degrees(dy) * 0.12) / 2600) * 2600
            fp = np.tanh(-110 * a[2] / 2600) * 2600
            sc = np.array([0.8, 0.9, 1.0, 1.1, 1.2])
            vy += h * (fy * sc - w**2 * ty - 2 * 0.32 * w * vy)
            ty += h * vy
            vp += h * (fp * sc - w**2 * tp - 2 * 0.34 * w * vp)
            tp += h * vp
            for k, sg in enumerate((1, -1)):
                fr = np.clip(-a[2] - 3, 0, 14) * 190
                f = np.array([-130 * a[1], 170 * a[0] - sg * fr - sg * abs(dy) * 6])
                f = np.tanh(f / 5000) * 5000
                vc[k] += h * (f - 190 * cp[k] - 2 * 0.30 * 13.8 * vc[k])
                cp[k] += h * vc[k]
                cp[k, 1] = np.clip(cp[k, 1] * sg, -34, 7) * sg
            f = np.array([34 * a[2] + 26 * a[1] * 0, -40 * a[0], -math.degrees(dy) * 0.35])
            f = np.tanh(f / 1200) * 1200
            vh += h * (f - 180 * hd - 2 * 0.45 * 13.4 * vh)
            hd += h * vh
        out.append(dict(tail=np.stack([tp, ty], 1).copy(), coat=cp.copy(), head=hd.copy()))
    if loop:
        out = out[-m:]
        out.append(out[0])
    else:
        for i, o in enumerate(out):
            f = float(sstep((n - 1 - i) * dt, 0, 0.40)) * float(sstep(i * dt, 0, 0.08))
            for k in o:
                o[k] = o[k] * f + (offset[k] if offset else 0)
    return out


def thin(t, v, tol):
    """Drops keys that linear interpolation reproduces within tol."""
    keepi = {0, len(t) - 1}
    st = [(0, len(t) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2:
            continue
        s = ((t[a + 1 : b] - t[a]) / (t[b] - t[a]))[:, None]
        e = np.abs(v[a + 1 : b] - (v[a] * (1 - s) + v[b] * s)).max(1)
        i = int(np.argmax(e))
        if e[i] > tol:
            keepi.add(a + 1 + i)
            st += [(a, a + 1 + i), (a + 1 + i, b)]
    k = sorted(keepi)
    return t[k], v[k]


def build(bones, ax):
    rig = Rig(bones, ax)
    raw, off = {}, None
    plain = clips(rig)
    gestures, arms = kroko_gestures.clips(rig, plain)
    for name, dur, fn, loop in plain + gestures:
        n = round(dur * FPS)
        n = max(n, 2)
        ts = np.linspace(0, dur, n + 1)
        C = []
        rig.reachmiss = 0
        for t in ts:
            c = {k: v.copy() for k, v in BASE.items()}
            c.update(
                {k: np.array(v, float) for k, v in fn(t % dur if loop and t < dur else (0 if loop else t)).items()}
            )
            C.append(c)
        if loop and name == "dance":
            C[-1]["root"][5] = -360
        sec = secondary(rig, C, dur / n, loop, off)
        if name == "idle":
            off = sec[0]
        Q, Tm, low = {b: [] for b in rig.names}, {}, 9
        for c, s in zip(C, sec):
            L, T = rig.solve(c, s)
            R, P = rig.world(L, T)
            for b in rig.names:
                q = quat(L[b])
                q = -q if Q[b] and q @ Q[b][-1] < 0 else q
                Q[b].append(q)
            for b in MOVED:
                Tm.setdefault(b, []).append(T.get(b, np.zeros(3)))
            for k in "LR":
                for p in (v3(0, -0.262, -0.105), v3(0, 0.075, -0.12)):
                    low = min(low, (P["foot." + k] + R["foot." + k] @ p)[2])
        raw[name] = (ts, {b: np.array(q) for b, q in Q.items()}, {b: np.array(x) for b, x in Tm.items()})
        gap = lambda b, i: np.degrees(2 * np.arccos(np.clip(abs(raw[name][1][b][i] @ raw["idle"][1][b][0]), 0, 1)))
        d0, worst = max((gap(b, i), b) for b in rig.names for i in ((0,) if loop else (0, -1))) if not loop else (0, "")
        dl = max(1 - abs(raw[name][1][b][0] @ raw[name][1][b][-1]) for b in rig.names)
        print(
            "CLIP %-8s %.2fs lowest sole %.0f mm, leg overreach %.0f mm, idle mismatch %.2f deg %s, seam %.5f"
            % (name, dur, low * 1000, rig.reachmiss * 1000, d0, worst, dl)
        )
    # A channel is written only if its bone leaves the rest pose in some clip; then every clip carries it,
    # so that switching clips never leaves a bone in a stale pose.
    out = {n: [] for n in raw}
    for b in rig.names:
        if any(np.abs(r[1][b] * np.sign(r[1][b][:, :1]) - v3(1, 0, 0, 0)).max() > 1e-4 for r in raw.values()):
            for n, (t, q, _) in raw.items():
                if b in kroko_gestures.channels(rig, n, arms):
                    out[n].append(
                        (b, "rotation", *thin(t, q[b], 0.008 if b[:3] in ("idx", "mid", "pin", "thb") else 0.0032))
                    )
    for b in MOVED:
        for n, (t, _, x) in raw.items():
            if b in kroko_gestures.channels(rig, n, arms):
                out[n].append((b, "translation", *thin(t, x[b], 0.0010)))
    return out
