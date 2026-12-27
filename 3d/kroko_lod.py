# Light version of the character for weak devices: the same bones and clips, far fewer triangles, one material per part.
# simplify() works on the finished meshes of build_kroko.py, so it needs no change when the clothes or the face change.
# Only existing points survive (half-edge collapse with quadric errors), so weights, normals and colours stay exact
# and the borders between two colours stay where they are.
import heapq
import numpy as np

# Share of triangles to keep per mesh; "kroko" with its sleeves gets what is left of BODY
BODY = 11000
GEAR = {
    "gear.shades": 820,
    "gear.board": 560,
    "gear.headphones": 560,
    "gear.cap": 640,
    "gear.chain": 700,
    "gear.crown": 560,
    "gear.jacket2": 1700,
}
KEEP_APART = {"lens"}  # the stage gives the lenses a material of their own
MATS = dict(
    skin=dict(rough=0.52, double=True),
    cloth=dict(rough=0.82, double=True),
    gloss=dict(rough=0.22),
    gold=dict(rough=0.25, metal=0.55),
    lens=dict(rough=0.08, metal=0.25),
)
FINE = (
    ("head", 2.6),
    ("jaw", 2.6),
    ("eye.L", 1.6),
    ("eye.R", 1.6),
    ("lid.L", 1.6),
    ("lid.R", 1.6),
    ("idx1.L", 2.0),
    ("idx2.L", 2.0),
    ("thb1.L", 2.0),
    ("thb2.L", 2.0),
    ("pin1.L", 2.0),
    ("pin2.L", 2.0),
    ("mid1.L", 1.6),
    ("mid2.L", 1.6),
    ("idx1.R", 2.0),
    ("idx2.R", 2.0),
    ("thb1.R", 2.0),
    ("thb2.R", 2.0),
    ("pin1.R", 2.0),
    ("pin2.R", 2.0),
    ("mid1.R", 1.6),
    ("mid2.R", 1.6),
)  # face and hands carry the gestures


def join(prims):
    """Several primitives as one: (V, N, C, J, W, F)."""
    k, Fs = 0, []
    for p in prims:
        Fs.append(p[6] + k)
        k += len(p[1])
    return [np.concatenate([p[i] for p in prims]) for i in range(1, 6)] + [np.concatenate(Fs)]


def reduce(V, N, C, J, W, F, target, weight):
    """Collapses edges until target triangles are left. weight: importance of the detail per point."""
    _, first, pid = np.unique(np.round(V * 20000).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    pid = pid.ravel()
    P = V[first]
    imp = np.zeros(len(P))
    np.maximum.at(imp, pid, weight)
    F = F[(pid[F[:, 0]] != pid[F[:, 1]]) & (pid[F[:, 1]] != pid[F[:, 2]]) & (pid[F[:, 2]] != pid[F[:, 0]])]
    G = pid[F]
    n = np.cross(P[G[:, 1]] - P[G[:, 0]], P[G[:, 2]] - P[G[:, 0]])
    area = np.linalg.norm(n, axis=1)
    n /= np.maximum(area, 1e-14)[:, None]

    # plane quadrics, weighted by area
    def planes(n, d, w):
        q = np.concatenate([n, d[:, None]], 1)
        return q[:, :, None] * q[:, None, :] * w[:, None, None]

    Q = np.zeros((len(P), 4, 4))
    q = planes(n, -(n * P[G[:, 0]]).sum(1), area)
    for i in range(3):
        np.add.at(Q, G[:, i], q)
    # borders: edges whose two sides do not share their corners (colour, crease or open edge)
    side = {}
    for f, (c, g) in enumerate(zip(F.tolist(), G.tolist())):
        for i in range(3):
            a, b = i, (i + 1) % 3
            k = (g[a], g[b]) if g[a] < g[b] else (g[b], g[a])
            side.setdefault(k, []).append((f, (c[a], c[b]) if g[a] < g[b] else (c[b], c[a])))
    border, ring = [], [set() for _ in P]
    for (a, b), s in side.items():
        if len(s) == 2 and s[0][1] == s[1][1]:
            continue
        border.append((a, b, s[0][0]))
        ring[a].add(b)
        ring[b].add(a)
    if border:
        B = np.array(border)
        e = P[B[:, 1]] - P[B[:, 0]]
        m = np.cross(e, n[B[:, 2]])
        L = np.linalg.norm(m, axis=1)
        m /= np.maximum(L, 1e-12)[:, None]
        q = planes(m, -(m * P[B[:, 0]]).sum(1), L**2 * 3)
        for i in range(2):
            np.add.at(Q, B[:, i], q)
    Q *= (imp**2)[:, None, None]
    faces, geo = F.tolist(), G.tolist()
    at = [set() for _ in P]
    for f, g in enumerate(geo):
        for v in g:
            at[v].add(f)
    pos = P.tolist()
    Ql = [tuple(q[np.triu_indices(4)]) for q in Q]
    stamp = [0] * len(P)
    alive = len(faces)
    dead = [False] * len(faces)
    heap = []

    def cost(q, p):
        x, y, z = p
        a, b, c, d, e, f, g, h, i, j = q
        return (
            a * x * x
            + 2 * b * x * y
            + 2 * c * x * z
            + 2 * d * x
            + e * y * y
            + 2 * f * y * z
            + 2 * g * y
            + h * z * z
            + 2 * i * z
            + j
        )

    def push(u, v):  # u disappears into v
        q = tuple(map(sum, zip(Ql[u], Ql[v])))
        p = pos[u]
        r = pos[v]
        l = (p[0] - r[0]) ** 2 + (p[1] - r[1]) ** 2 + (p[2] - r[2]) ** 2
        heapq.heappush(heap, (max(cost(q, r), 0) + 1e-7 * l * l + 1e-12 * l, u, v, stamp[u], stamp[v]))

    def around(u):
        return {w for f in at[u] for w in geo[f] if w != u}

    for u in range(len(P)):
        for v in around(u):
            push(u, v)
    while heap and alive > target:
        _, u, v, su, sv = heapq.heappop(heap)
        if stamp[u] != su or stamp[v] != sv or not at[u]:
            continue
        shared = at[u] & at[v]
        if not shared:
            continue
        if ring[u]:  # a border point moves only along its border and never ends one
            if v not in ring[u] or len(ring[u]) != 2:
                continue
        elif len(shared) != 2:
            continue
        if len(around(u) & around(v)) > len(shared):
            continue  # would fold the surface onto itself
        # the corner of v that belongs to the same side as each corner of u
        to = {}
        for f in shared:
            c, g = faces[f], geo[f]
            to[c[g.index(u)]] = c[g.index(v)]
        rest = at[u] - shared
        r = pos[v]
        ok = all(faces[f][geo[f].index(u)] in to for f in rest)
        if ok:
            for f in rest:  # no triangle may flip
                a, b, c = (pos[w] for w in geo[f])
                i = geo[f].index(u)
                t = [a, b, c]
                t[i] = r

                def nrm(a, b, c):
                    x, y, z, p, q, s = b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]
                    return y * s - z * q, z * p - x * s, x * q - y * p

                o, m = nrm(a, b, c), nrm(*t)
                dot = o[0] * m[0] + o[1] * m[1] + o[2] * m[2]
                lo, lm = sum(x * x for x in o) ** 0.5, sum(x * x for x in m) ** 0.5
                if dot <= 0.25 * lo * lm or lm < 1e-9:
                    ok = False
                    break
        if not ok:
            continue
        for f in shared:
            dead[f] = True
            alive -= 1
            for w in geo[f]:
                at[w].discard(f)
        for f in rest:
            i = geo[f].index(u)
            faces[f][i] = to[faces[f][i]]
            geo[f][i] = v
            at[v].add(f)
        at[u] = set()
        Ql[v] = tuple(map(sum, zip(Ql[u], Ql[v])))
        stamp[u] += 1
        stamp[v] += 1
        for w in ring[u]:
            ring[w].discard(u)
            if w != v:
                ring[w].add(v)
                ring[v].add(w)
        ring[u] = set()
        for w in around(v):
            push(v, w)
            push(w, v)
    F = np.array([f for f, d in zip(faces, dead) if not d])
    used, inv = np.unique(F, return_inverse=True)
    return [x[used] for x in (V, N, C, J, W)] + [inv.reshape(-1, 3)]


def simplify(meshes, bones):
    """meshes as for lib.write_glb. Returns the light meshes in the same form."""
    ids = {b[0]: i for i, b in enumerate(bones)}
    fine = np.ones(len(bones))
    for b, w in FINE:
        fine[ids[b]] = w
    count = lambda n: sum(len(p[6]) for p in meshes[n])
    body = {n: count(n) for n in ("kroko", "kroko.sleeves") if n in meshes}
    out = {}
    for name, prims in meshes.items():
        goal = BODY * body[name] / sum(body.values()) if name in body else GEAR.get(name, count(name) * 0.4)
        share = goal / count(name)
        groups = {}
        for p in prims:
            groups.setdefault(p[0] if p[0] in KEEP_APART else "", []).append(p)
        out[name] = []
        for key, ps in groups.items():
            main = max(ps, key=lambda p: len(p[6]))[0]
            V, N, C, J, W, F = join(ps)
            out[name].append(
                (
                    key or main,
                    *reduce(
                        V, N, C, J, W, F, share * len(F), (fine[J] * W).sum(1) if name in body else np.ones(len(V))
                    ),
                )
            )
        print(
            "LOD %-15s %5d -> %5d triangles, %d -> %d draw calls"
            % (name, count(name), sum(len(p[6]) for p in out[name]), len(prims), len(out[name]))
        )
    print(
        "LOD body with shades and board",
        sum(len(p[6]) for n in ("kroko", "kroko.sleeves", "gear.shades", "gear.board") if n in out for p in out[n]),
    )
    return out
