# Shared building blocks for the Blender scripts: shapes as signed distance functions (SDF),
# turned into a smooth mesh (surface nets), plus colours, materials and export.
import bpy, math
import numpy as np
from mathutils import Vector

D = math.radians


def reset(fps=30):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = fps
    return bpy.context.scene


def lin(h):
    h = h.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return np.array([x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c])


def mix(a, b, t):
    t = np.clip(np.asarray(t, float), 0, 1)[..., None]
    return a * (1 - t) + b * t


# Distance functions
def ell(p, c, r):
    r = np.array(r, float)
    q = p - np.array(c, float)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / (r * r), axis=-1)
    return np.where(k1 > 1e-9, k0 * (k0 - 1) / np.maximum(k1, 1e-9), -r.min())


def cap(p, a, b, ra, rb, flat=1.0):
    """Capsule from a to b with two radii; flat < 1 squashes it in z."""
    a, b = np.array(a, float), np.array(b, float)
    s = np.array([1, 1, 1 / flat])
    pa, ba = (p - a) * s, (b - a) * s
    t = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    return (np.linalg.norm(pa - t[..., None] * ba, axis=-1) - (ra + (rb - ra) * t)) * (flat if flat < 1 else 1)


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4


def smax(a, b, k):
    return -smin(-a, -b, k)


def surface(fn, lo, hi, h):
    """Mesh of the surface fn = 0 inside the box lo..hi with grid spacing h."""
    ax = [np.arange(lo[i], hi[i] + h, h) for i in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing="ij"), -1)
    F = fn(P.reshape(-1, 3)).reshape(P.shape[:3])
    S = F < 0
    n = np.array(F.shape) - 1
    cs = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    at = lambda A, c: A[c[0] : c[0] + n[0], c[1] : c[1] + n[1], c[2] : c[2] + n[2]]
    acc, cnt = np.zeros(tuple(n) + (3,)), np.zeros(tuple(n))
    for a in cs:
        for d in range(3):
            if a[d]:
                continue
            b = tuple(1 if i == d else a[i] for i in range(3))
            fa, fb = at(F, a), at(F, b)
            cr = at(S, a) != at(S, b)
            t = np.where(cr, fa / np.where(cr, fa - fb, 1), 0)
            off = np.zeros(tuple(n) + (3,))
            off[...] = a
            off[..., d] = t
            acc += off * cr[..., None]
            cnt += cr
    act = cnt > 0
    idx = -np.ones(tuple(n), int)
    idx[act] = np.arange(act.sum())
    V = (np.argwhere(act) + acc[act] / cnt[act][:, None]) * h + np.array(lo)
    faces = []
    for d in range(3):
        u, v = (d + 1) % 3, (d + 2) % 3
        s0 = [slice(None)] * 3
        s1 = [slice(None)] * 3
        s0[d], s1[d] = slice(0, -1), slice(1, None)
        A, B = S[tuple(s0)], S[tuple(s1)]
        e = np.argwhere(A != B)
        e = e[(e[:, u] > 0) & (e[:, v] > 0) & (e[:, u] < n[u]) & (e[:, v] < n[v])]
        eu, ev = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[v]
        q = np.stack([idx[tuple((e - o).T)] for o in (eu + ev, ev, 0 * eu, eu)], 1)
        inside = A[tuple(e.T)]
        q[~inside] = q[~inside][:, ::-1]
        faces.append(q)
    return V, np.concatenate(faces)


# Meshes and materials
def setcol(me, col):
    a = me.color_attributes.get("Col") or me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    c = np.ones((len(me.vertices), 4), np.float32)
    c[:, :3] = col
    a.data.foreach_set("color", c.ravel())
    me.color_attributes.active_color = a


def coords(me):
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", v)
    return v.reshape(-1, 3).astype(float)


def obj(name, V, F, col, mat, ratio=1.0, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in F])
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if ratio < 1:
        m = o.modifiers.new("d", "DECIMATE")
        m.ratio = ratio
        dg = bpy.context.evaluated_depsgraph_get()
        o.data = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        o.modifiers.clear()
        me = o.data
        me.name = name
    setcol(me, col(coords(me)) if callable(col) else col)
    me.polygons.foreach_set("use_smooth", [smooth] * len(me.polygons))
    me.materials.append(mat)
    return o


def sdfobj(name, fn, lo, hi, h, col, mat, ratio=1.0):
    V, F = surface(fn, lo, hi, h)
    return obj(name, V, F, col, mat, ratio)


def ball(name, c, r, col, mat, seg=20, rings=14, axis=(0, -1, 0)):
    """Sphere whose pole points along axis; col may depend on the angle to the pole."""
    V, F, ang = [], [], []
    q = Vector((0, 0, 1)).rotation_difference(Vector(axis))
    r = np.array(r if hasattr(r, "__len__") else (r, r, r), float)
    for i in range(rings + 1):
        for j in range(seg):
            t, p = math.pi * i / rings, 2 * math.pi * j / seg
            v = q @ Vector((math.sin(t) * math.cos(p), math.sin(t) * math.sin(p), math.cos(t)))
            V.append(np.array(v) * r + np.array(c))
            ang.append(math.degrees(t))
    for i in range(rings):
        for j in range(seg):
            a, b = i * seg + j, i * seg + (j + 1) % seg
            F.append((a, a + seg, b + seg, b))
    return obj(name, V, F, col(np.array(ang)) if callable(col) else col, mat)


def tube(name, pts, r, col, mat, seg=8, closed=False):
    """Tube along a list of points; r is a number or a list."""
    P = [Vector(p) for p in pts]
    n = len(P)
    rs = r if hasattr(r, "__len__") else [r] * n
    V, F, up = [], [], None
    for i, p in enumerate(P):
        a = P[(i - 1) % n] if closed or i else p
        b = P[(i + 1) % n] if closed or i < n - 1 else p
        t = (b - a).normalized()
        if up is None:
            up = t.orthogonal().normalized()
        up = (up - t * up.dot(t)).normalized()
        w = t.cross(up)
        for j in range(seg):
            f = 2 * math.pi * j / seg
            V.append(p + (up * math.cos(f) + w * math.sin(f)) * rs[i])
    for i in range(n if closed else n - 1):
        for j in range(seg):
            a, b, k = i * seg + j, i * seg + (j + 1) % seg, ((i + 1) % n)
            F.append((a, b, k * seg + (j + 1) % seg, k * seg + j))
    if not closed:
        F += [tuple(range(seg))[::-1], tuple((n - 1) * seg + j for j in range(seg))]
    return obj(name, V, F, col, mat)


def material(name, rough=0.55, metal=0.0, vcol=True, emit=None, strength=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if vcol:
        a = m.node_tree.nodes.new("ShaderNodeVertexColor")
        a.layer_name = "Col"
        m.node_tree.links.new(a.outputs["Color"], b.inputs["Base Color"])
    if emit:
        b.inputs["Base Color"].default_value = (0, 0, 0, 1)
        b.inputs["Emission Color"].default_value = tuple(lin(emit)) + (1,)
        b.inputs["Emission Strength"].default_value = strength
    return m


def join(name, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    return o


def export(path, anim=False):
    kw = dict(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_animations=anim,
        export_vertex_color="MATERIAL",
        export_cameras=False,
        export_lights=False,
    )
    if anim:
        kw.update(
            export_animation_mode="ACTIONS",
            export_force_sampling=True,
            export_frame_step=2,
            export_optimize_animation_size=True,
        )
    bpy.ops.export_scene.gltf(**kw)


# Exact cut lines, cloth sheets and a lean GLB writer (character)
def cv(x, xs, ys):
    """Smooth curve through control points without overshoot (monotone cubic interpolation)."""
    x, xs, ys = np.asarray(x, float), np.asarray(xs, float), np.asarray(ys, float)
    h, d = np.diff(xs), np.diff(ys) / np.diff(xs)
    m = np.zeros(len(xs))
    if len(xs) > 2:
        w1, w2 = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
        ok = d[1:] * d[:-1] > 0
        den = np.where(ok, w1 / np.where(ok, d[:-1], 1) + w2 / np.where(ok, d[1:], 1), 1)
        m[1:-1] = np.where(ok, (w1 + w2) / den, 0)
    x = np.clip(x, xs[0], xs[-1])
    i = np.clip(np.searchsorted(xs, x, "right") - 1, 0, len(h) - 1)
    t = (x - xs[i]) / h[i]
    return (
        (1 + 2 * t) * (1 - t) ** 2 * ys[i]
        + t * (1 - t) ** 2 * h[i] * m[i]
        + t * t * (3 - 2 * t) * ys[i + 1]
        + t * t * (t - 1) * h[i] * m[i + 1]
    )


def sstep(x, a, b):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def gradient(fn, p, e=1e-3):
    g = np.stack([fn(p + np.eye(3)[i] * e) - fn(p - np.eye(3)[i] * e) for i in range(3)], -1) / (2 * e)
    return g / np.maximum(np.linalg.norm(g, axis=1), 1e-9)[:, None]


def onto(fn, V, level=0.0, steps=4):
    """Moves points along the surface normal onto fn = level."""
    V = np.array(V, float)
    for _ in range(steps):
        e = 1e-3
        g = np.stack([fn(V + np.eye(3)[i] * e) - fn(V - np.eye(3)[i] * e) for i in range(3)], -1) / (2 * e)
        s = np.clip((fn(V) - level) / np.maximum((g**2).sum(1), 0.05), -0.02, 0.02)
        V -= g * s[:, None]
    return V


def tris(F):
    F = np.asarray(F)
    return F if F.shape[1] == 3 else np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])


def fine(fn, lo, hi, h, ratio=1.0):
    """Like surface(), then decimated and projected back onto the true surface; returns triangles."""
    V, F = surface(fn, lo, hi, h)
    V = onto(fn, V, 0, 2)
    F = tris(F)
    if ratio < 1:
        me = bpy.data.meshes.new("tmp")
        me.from_pydata(V.tolist(), [], F.tolist())
        o = bpy.data.objects.new("tmp", me)
        bpy.context.scene.collection.objects.link(o)
        m = o.modifiers.new("d", "DECIMATE")
        m.ratio = ratio
        ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        m2 = ev.to_mesh()
        m2.calc_loop_triangles()
        V = coords(m2)
        F = np.array([t.vertices[:] for t in m2.loop_triangles])
        ev.to_mesh_clear()
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(me)
        V = onto(fn, V, 0, 2)
    return V, F


def cut(V, F, field, snap=0.14):
    """Cuts the triangle mesh exactly along field = 0. Afterwards every triangle lies fully on one side."""
    V, F = np.array(V, float), np.asarray(F)
    s = field(V)
    E = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0)
    for a, b in E[(s[E[:, 0]] * s[E[:, 1]]) < 0]:
        if s[a] * s[b] >= 0:
            continue
        t = s[a] / (s[a] - s[b])
        if t < snap:
            V[a] += (V[b] - V[a]) * t
            s[a] = 0
        elif t > 1 - snap:
            V[b] += (V[a] - V[b]) * (1 - t)
            s[b] = 0
    E = E[(s[E[:, 0]] * s[E[:, 1]]) < 0]
    if not len(E):
        return V, F
    lo, hi = V[E[:, 0]].copy(), V[E[:, 1]].copy()
    sl = s[E[:, 0]]
    for _ in range(14):
        m = (lo + hi) / 2
        k = field(m) * sl > 0
        lo[k] = m[k]
        hi[~k] = m[~k]
    new = {(a, b): len(V) + i for i, (a, b) in enumerate(E.tolist())}
    V = np.concatenate([V, (lo + hi) / 2])
    g = np.sign(s)
    out = []
    at = lambda a, b: new[(a, b) if a < b else (b, a)]
    mixed = (g[F].max(1) > 0) & (g[F].min(1) < 0)
    for f in F[mixed].tolist():
        q = []
        for i in range(3):
            a, b = f[i], f[(i + 1) % 3]
            q.append((a, g[a]))
            if g[a] * g[b] < 0:
                q.append((at(a, b), 0))
        for side in (1, -1):
            r = [v for v, x in q if x * side >= 0]
            out += [(r[0], r[i], r[i + 1]) for i in range(1, len(r) - 1)]
    return V, np.concatenate([F[~mixed], np.array(out)])


def keep(V, F, field):
    """Keeps only triangles with field > 0 at their centroid (call cut() first)."""
    return V, F[field(V[F].mean(1)) > 0]


def vnormals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for i in range(3):
        np.add.at(N, F[:, i], n)
    return N / np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]


def rim(V, F, N, th):
    """Edge strip of an open surface: gives cloth visible thickness. Returns V, F, N."""
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    have = set(map(tuple, e.tolist()))
    b = np.array([x for x in e.tolist() if (x[1], x[0]) not in have])
    P, Q = V[b[:, 0]], V[b[:, 1]]
    n = np.cross(Q - P, N[b[:, 0]] + N[b[:, 1]])
    # average the edge normal per point so the edge shades smoothly
    acc = np.zeros_like(V)
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    np.add.at(acc, b[:, 0], n)
    np.add.at(acc, b[:, 1], n)
    acc /= np.maximum(np.linalg.norm(acc, axis=1), 1e-12)[:, None]
    u = np.unique(b)
    ix = {k: i for i, k in enumerate(u.tolist())}
    m = len(u)
    a, c = np.array([ix[k] for k in b[:, 0]]), np.array([ix[k] for k in b[:, 1]])
    return (
        np.concatenate([V[u], V[u] - N[u] * th]),
        np.concatenate([np.stack([a, a + m, c], 1), np.stack([c, a + m, c + m], 1)]),
        np.concatenate([acc[u], acc[u]]),
    )


def smoothw(F, W, n):
    """Smooths weights (points x bones) across mesh neighbours."""
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    e = np.unique(np.concatenate([e, e[:, ::-1]]), axis=0)
    c = np.maximum(np.bincount(e[:, 0], minlength=len(W)), 1)[:, None]
    for _ in range(n):
        A = np.zeros_like(W)
        np.add.at(A, e[:, 0], W[e[:, 1]])
        W = np.where(c > 1, (W + A / c) / 2, W)
    return W


def write_glb(path, rig, bones, meshes, mats, clips):
    """Writes a lean GLB. bones: [(name, head, parent index)], every bone has an identity rest rotation.
    meshes: {name: [(material, V, N, C, J, W, F)]}; clips: {name: [(bone, 'rotation'|'translation', times, values)]}.
    Input in Blender axes (Z up), output in glTF axes (Y up)."""
    import json, struct

    ax = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
    blob, views, acc = bytearray(), [], []

    def put(a, typ, target=None, norm=False, mm=False, stride=None):
        a = np.ascontiguousarray(a)
        while len(blob) % 4:
            blob.append(0)
        v = dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes)
        if target:
            v["target"] = target
        if stride:
            v["byteStride"] = stride
        blob.extend(a.tobytes())
        views.append(v)
        ct = {"b": 5120, "B": 5121, "h": 5122, "H": 5123, "f": 5126}[a.dtype.char]
        n = dict(bufferView=len(views) - 1, componentType=ct, count=len(a), type=typ)
        if norm:
            n["normalized"] = True
        if mm:
            b = a.reshape(len(a), -1)
            n["min"], n["max"] = b.min(0).tolist(), b.max(0).tolist()
        acc.append(n)
        return len(acc) - 1

    nodes = []
    H = [np.array(b[1], float) for b in bones]
    for i, (n, h, p) in enumerate(bones):
        d = dict(name=n, translation=[round(float(x), 5) for x in ax(H[i] - (H[p] if p >= 0 else 0))])
        c = [j for j, b in enumerate(bones) if b[2] == i]
        if c:
            d["children"] = c
        nodes.append(d)
    ibm = np.tile(np.eye(4, dtype=np.float32), (len(bones), 1, 1))
    ibm[:, 3, :3] = -np.array([ax(h) for h in H])
    skin = dict(
        name=rig,
        joints=list(range(len(bones))),
        skeleton=0,
        inverseBindMatrices=put(ibm.reshape(-1, 16).astype("f"), "MAT4"),
    )
    gm, top = [], [0]
    for n, prims in meshes.items():
        ps = []
        for m, V, N, C, J, W, F in prims:
            nn = np.zeros((len(N), 4), np.int8)
            nn[:, :3] = np.round(ax(N) * 127)
            cc = np.full((len(C), 4), 255, np.uint8)
            cc[:, :3] = np.round(np.clip(C, 0, 1) * 255)
            w = np.round(W * 255).astype(int)
            w[:, 0] += 255 - w.sum(1)
            ps.append(
                dict(
                    attributes=dict(
                        POSITION=put(ax(V).astype("f"), "VEC3", 34962, mm=True),
                        NORMAL=put(nn, "VEC3", 34962, True, stride=4),
                        COLOR_0=put(cc, "VEC4", 34962, True),
                        JOINTS_0=put(J.astype(np.uint8), "VEC4", 34962),
                        WEIGHTS_0=put(w.astype(np.uint8), "VEC4", 34962, True),
                    ),
                    indices=put(F.ravel().astype(np.uint16), "SCALAR", 34963),
                    material=list(mats).index(m),
                )
            )
        gm.append(dict(name=n, primitives=ps))
        nodes.append(dict(name=n, mesh=len(gm) - 1, skin=0))
        top.append(len(nodes) - 1)
    nodes.append(dict(name=rig, children=top))
    ans = []
    ocache = {}

    while len(blob) % 4:
        blob.append(0)
    curves = len(views)  # all animation data lives in one buffer view
    views.append(dict(buffer=0, byteOffset=len(blob), byteLength=0))

    def once(a, typ, mm=False):  # identical curves share one accessor; rotations are 16 bit
        k = (typ, a.tobytes())
        if k not in ocache:
            n = dict(
                bufferView=curves,
                byteOffset=len(blob) - views[curves]["byteOffset"],
                componentType=5126 if a.dtype.char == "f" else 5122,
                count=len(a),
                type=typ,
            )
            if a.dtype.char == "h":
                n["normalized"] = True
            if mm:
                n["min"], n["max"] = [float(a.min())], [float(a.max())]
            blob.extend(np.ascontiguousarray(a).tobytes())
            views[curves]["byteLength"] = len(blob) - views[curves]["byteOffset"]
            acc.append(n)
            ocache[k] = len(acc) - 1
        return ocache[k]

    ids = {b[0]: i for i, b in enumerate(bones)}
    for n, chans in clips.items():
        ch, sa = [], []
        for b, kind, t, v in chans:
            t = np.asarray(t, "f")
            if kind == "rotation":  # (w, x, y, z) -> (x, z, -y, w)
                o = once(np.round(np.stack([v[:, 1], v[:, 3], -v[:, 2], v[:, 0]], 1) * 32767).astype(np.int16), "VEC4")
            else:
                i = ids[b]
                o = once(ax(v + H[i] - (H[bones[i][2]] if bones[i][2] >= 0 else 0)).astype("f"), "VEC3")
            sa.append(dict(input=once(t, "SCALAR", True), output=o, interpolation="LINEAR"))
            ch.append(dict(sampler=len(sa) - 1, target=dict(node=ids[b], path=kind)))
        ans.append(dict(name=n, channels=ch, samplers=sa))
    while len(blob) % 4:
        blob.append(0)
    G = dict(
        asset=dict(version="2.0"),
        extensionsUsed=["KHR_mesh_quantization"],
        extensionsRequired=["KHR_mesh_quantization"],
        scene=0,
        scenes=[dict(nodes=[len(nodes) - 1])],
        nodes=nodes,
        skins=[skin],
        meshes=gm,
        materials=[
            dict(
                name=n,
                doubleSided=d.get("double", False),
                pbrMetallicRoughness=dict(metallicFactor=d.get("metal", 0), roughnessFactor=d.get("rough", 0.6)),
            )
            for n, d in mats.items()
        ],
        animations=ans,
        accessors=acc,
        bufferViews=views,
        buffers=[dict(byteLength=len(blob))],
    )
    js = json.dumps(G, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(blob)))
        f.write(struct.pack("<I4s", len(js), b"JSON") + js)
        f.write(struct.pack("<I4s", len(blob), b"BIN\0") + bytes(blob))
