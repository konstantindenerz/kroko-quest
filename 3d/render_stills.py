# Renders the stills in public/img/ and the review pictures in shots/ from the GLB files.
# Usage: Blender -b --factory-startup -P 3d/render_stills.py -- [--mood night|sunset|mix] [--only NAME,...]
#        [--out DIR] [--fast]
#   NAME: maps, map1, map2, map3, reward, kroko, gear (default: these, the shipped stills)
#         sheet (overview of all templates in shots/world/)
#         icon (app icon in public/, needs rsvg-convert)
# Safe to run again whenever a model changes: missing clips, gear or a missing kroko.glb are skipped with a note.
import os, sys, math, json, subprocess, tempfile, random, argparse

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import bpy
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view
import build_world as W
from lib import lin, D

ROOT = os.path.normpath(os.path.join(HERE, ".."))
MODELS, IMG, SHOTS = (os.path.join(ROOT, *p) for p in (("3d", "models"), ("public", "img"), ("shots",)))

# moods: sky, neon, sun and light in one place
# sky: (height above the horizon 0..1, colour); neon: overrides by material name; sun: seven bands, top to bottom.
MOODS = {
    "night": dict(
        sky=[(0, "#0e5a78"), (0.05, "#0d3a66"), (0.16, "#0c2150"), (0.45, "#081030"), (1, "#040719")],
        stars=1.0,
        neon=dict(orange="#38b6ff", gold="#8ff3ea", pink="#19e3d6", window="#ffc27a"),
        sun=("#e9fffb", "#bff7f1", "#8fece9", "#5fd9e6", "#3bbfe6", "#2a9fdc", "#2280c8"),
        sun_scale=0.62,
        water="#04122e",
        key=("#8fb8ff", 1.0),
        rim=("#2fd8e0", 1.5),
        haze="#0d3a66",
    ),
    "sunset": dict(
        sky=[
            (0, "#ff8f62"),
            (0.03, "#f4714c"),
            (0.075, "#b9485f"),
            (0.14, "#70357c"),
            (0.25, "#3d2877"),
            (0.5, "#1c174c"),
            (1, "#0b1030"),
        ],
        stars=0.35,
        neon={},
        sun=W.SUN,
        sun_scale=1.0,
        water="#120f38",
        key=("#b7a6ff", 1.0),
        rim=("#ff9a50", 2.4),
        haze="#a14a55",
    ),
    "mix": dict(
        sky=[
            (0, "#c4468c"),
            (0.035, "#7d378c"),
            (0.10, "#472a82"),
            (0.28, "#221a5c"),
            (0.7, "#101440"),
            (1, "#080c28"),
        ],
        stars=0.7,
        neon=dict(orange="#ff4f9a", gold="#19e3d6", pink="#ff4f9a", window="#ffb35c"),
        sun=("#ffd84f", "#ffc053", "#ff9f5c", "#ff7f6a", "#ff6480", "#ff4f9a", "#d9459f"),
        sun_scale=0.8,
        water="#0d1038",
        key=("#a9b4ff", 1.0),
        rim=("#ff7ab0", 1.7),
        haze="#6a2f86",
    ),
}

ap = argparse.ArgumentParser()
ap.add_argument("--mood", choices=list(MOODS), default="sunset")
ap.add_argument("--only", default="maps,reward,kroko,gear")
ap.add_argument("--out", help="write everything to this folder instead")
ap.add_argument("--fast", action="store_true", help="fewer samples for a quick look")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
TMP = tempfile.mkdtemp(prefix="stills-")
TPL = {}


def note(*a):
    print("STILLS", *a, flush=True)


# scene setup
def start(size, samples=96, engine="CYCLES", transparent=False):
    sc = W.reset()
    TPL.clear()
    r = sc.render
    r.resolution_x, r.resolution_y = size
    r.resolution_percentage = 50 if args.fast else 100
    r.engine = engine
    r.film_transparent = transparent
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA" if transparent else "RGB"
    sc.view_settings.view_transform = "Standard"
    if engine == "CYCLES":
        c = sc.cycles
        c.samples, c.use_denoising, c.max_bounces, c.sample_clamp_indirect = (24 if args.fast else samples), True, 5, 4
        try:
            p = bpy.context.preferences.addons["cycles"].preferences
            p.compute_device_type = "METAL"
            p.get_devices()
            for d in p.devices:
                d.use = True
            c.device = "GPU"
        except Exception as e:
            note("rendering on the CPU:", e)
    return sc


def load_world():
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, "world.glb"))
    for o in set(bpy.data.objects) - before:
        if o.parent is None:
            TPL[o.name] = o
    for o in list(set(bpy.data.objects) - before):
        for c in list(o.users_collection):
            c.objects.unlink(o)


def place(name, x=0, y=0, z=0, rz=0, s=1.0, lid=0):
    def copy(o, parent=None):
        n = o.copy()
        bpy.context.scene.collection.objects.link(n)
        if parent:
            n.parent = parent
        for c in o.children:
            k = copy(c, n)
            if c.name.endswith(".lid"):
                k.rotation_mode = "XYZ"
                k.rotation_euler = (D(-lid), 0, 0)
        return n

    n = copy(TPL[name])
    n.rotation_mode = "XYZ"
    n.location, n.rotation_euler, n.scale = (x, y, z), (0, 0, D(rz)), (s, s, s)
    return n


def principled(m):
    return next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)


def tint(mood, glow=4.0):
    """Recolour neon materials by name and let them light their surroundings more than the camera sees."""
    for m in bpy.data.materials:
        key = m.name.split(".")
        if key[0] != "neon" or not m.use_nodes:
            continue
        k = key[1]
        h = mood["sun"][int(k[3])] if k.startswith("sun") else mood["neon"].get(k, W.NEON.get(k))
        b = principled(m)
        b.inputs["Emission Color"].default_value = (*lin(h), 1)
        nt = m.node_tree
        lp, ma = nt.nodes.new("ShaderNodeLightPath"), nt.nodes.new("ShaderNodeMath")
        ma.operation = "MULTIPLY_ADD"
        ma.inputs[1].default_value, ma.inputs[2].default_value = (
            0.4 if k in ("pool", "window") or k.startswith("sun") else 1
        ) * glow, 1.05
        nt.links.new(lp.outputs["Is Diffuse Ray"], ma.inputs[0])
        nt.links.new(ma.outputs[0], b.inputs["Emission Strength"])


def sky(mood, strength=1.0):
    w = bpy.data.worlds.new("sky")
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    N, L = nt.nodes, nt.links
    bg = next(n for n in N if n.type == "BACKGROUND")
    tc, sx, cr = N.new("ShaderNodeTexCoord"), N.new("ShaderNodeSeparateXYZ"), N.new("ShaderNodeValToRGB")
    L.new(tc.outputs["Generated"], sx.inputs[0])
    L.new(sx.outputs["Z"], cr.inputs[0])
    e = cr.color_ramp.elements
    st = mood["sky"]
    e[0].position, e[0].color = 0, (*lin(st[0][1]), 1)
    e[1].position, e[1].color = 1, (*lin(st[-1][1]), 1)
    for p, h in st[1:-1]:
        q = e.new(p)
        q.color = (*lin(h), 1)
    # sparse stars, only high above the horizon
    vo, lt, mx, ad, up = (
        N.new("ShaderNodeTexVoronoi"),
        N.new("ShaderNodeMath"),
        N.new("ShaderNodeMath"),
        N.new("ShaderNodeMix"),
        N.new("ShaderNodeMapRange"),
    )
    vo.inputs["Scale"].default_value = 95
    lt.operation, lt.inputs[1].default_value = "LESS_THAN", 0.075
    up.inputs["From Min"].default_value, up.inputs["From Max"].default_value = 0.10, 0.45
    mx.operation = "MULTIPLY"
    ad.data_type, ad.blend_type = "RGBA", "ADD"
    rgba = [s for s in ad.inputs if s.type == "RGBA"]
    L.new(tc.outputs["Generated"], vo.inputs["Vector"])
    L.new(vo.outputs["Distance"], lt.inputs[0])
    L.new(sx.outputs["Z"], up.inputs["Value"])
    L.new(lt.outputs[0], mx.inputs[0])
    L.new(up.outputs[0], mx.inputs[1])
    L.new(mx.outputs[0], ad.inputs[0])
    L.new(cr.outputs[0], rgba[0])
    v = mood["stars"]
    rgba[1].default_value = (v, v, v, 1)
    L.new(next(s for s in ad.outputs if s.type == "RGBA"), bg.inputs["Color"])
    bg.inputs["Strength"].default_value = strength


def water(mood):
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 120, 0))
    o = bpy.context.object
    m = bpy.data.materials.new("water")
    m.use_nodes = True
    nt = m.node_tree
    b = principled(m)
    b.inputs["Base Color"].default_value = (*lin(mood["water"]), 1)
    b.inputs["Roughness"].default_value, b.inputs["IOR"].default_value = 0.09, 1.45
    tc, mp, no, bu = (nt.nodes.new("ShaderNode" + x) for x in ("TexCoord", "Mapping", "TexNoise", "Bump"))
    mp.inputs["Scale"].default_value = (0.55, 1.5, 1)
    no.inputs["Scale"].default_value, no.inputs["Detail"].default_value = 1.5, 3
    bu.inputs["Strength"].default_value, bu.inputs["Distance"].default_value = 0.15, 0.2
    nt.links.new(tc.outputs["Object"], mp.inputs[0])
    nt.links.new(mp.outputs[0], no.inputs["Vector"])
    nt.links.new(no.outputs[0], bu.inputs["Height"])
    nt.links.new(bu.outputs[0], b.inputs["Normal"])
    o.data.materials.append(m)


def light(loc, target, color, power, size=8.0):
    d = bpy.data.lights.new("l", "AREA")
    d.energy, d.size, d.color = power, size, lin(color)
    o = bpy.data.objects.new("l", d)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.visible_glossy = loc, False
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o


def sunlight(direction, color, power, angle=8):
    d = bpy.data.lights.new("s", "SUN")
    d.energy, d.angle, d.color = power, D(angle), lin(color)
    o = bpy.data.objects.new("s", d)
    bpy.context.scene.collection.objects.link(o)
    o.visible_glossy = False  # no glitter path; the disc itself mirrors in the water
    o.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()


def camera(loc, target, lens=50, ortho=None):
    d = bpy.data.cameras.new("c")
    d.lens, d.clip_end = lens, 500
    if ortho:
        d.type, d.ortho_scale = "ORTHO", ortho
    o = bpy.data.objects.new("c", d)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = o
    bpy.context.view_layer.update()
    return o


def lagoon(mood, sun_x=0.0, far=62, sun_size=2.4, sky_size=1.75, lift=-1.2):
    """Everything around the islands: sky, water, skyline, sun and light."""
    sky(mood)
    water(mood)
    place("skyline", 0, far, 0, 0, sky_size)
    s = sun_size * mood["sun_scale"]
    place("sun", sun_x, far + 25, lift * s, 0, s)
    c, p = mood["key"]
    sunlight((0.45, 0.8, -0.75), c, 1.5 * p, 12)
    c, p = mood["rim"]
    sunlight((-0.15, -0.9, -0.32), c, 1.1 * p, 6)


# character
def load_kroko(clip="idle", t=0.5, gear=()):
    """Import Kroko in the pose of a clip at relative time t. Returns the root object or None."""
    path = os.path.join(MODELS, "kroko.glb")
    if not os.path.exists(path):
        note("kroko.glb is missing, picture without the character")
        return None
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = set(bpy.data.objects) - before
    rig = next((o for o in new if o.type == "ARMATURE"), None)
    for o in new:
        if o.name.startswith("gear.") and o.name not in gear:
            o.hide_render = True
    for g in gear:
        if g not in {o.name for o in new}:
            note("no", g, "in kroko.glb")
    acts = {a.name.split("_kroko")[0].split("|")[-1]: a for a in bpy.data.actions}
    if rig:
        ad = rig.animation_data or rig.animation_data_create()
        for tr in list(ad.nla_tracks):
            ad.nla_tracks.remove(tr)
        a = acts.get(clip) or acts.get("wave") or acts.get("idle")
        if clip not in acts:
            note("no clip", clip, "- using", a.name if a else "the rest pose")
        if a:
            ad.action = a
            if getattr(a, "slots", None):
                ad.action_slot = a.slots[0]
            f0, f1 = a.frame_range
            bpy.context.scene.frame_set(round(f0 + (f1 - f0) * t))
    roots = [o for o in new if o.parent is None]
    root = bpy.data.objects.new("kroko.root", None)
    bpy.context.scene.collection.objects.link(root)
    for o in roots:
        o.parent = root
    return root


# output
def run(*cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def render(name):
    p = os.path.join(TMP, name + ".png")
    bpy.context.scene.render.filepath = p
    bpy.ops.render.render(write_still=True)
    return p


def glow(src, amount=0.55, radius=1.0):
    """Bloom: blur the bright parts at two radii and screen them over the picture."""
    out = src[:-4] + "-glow.png"
    h = bpy.context.scene.render.resolution_y * bpy.context.scene.render.resolution_percentage / 100 / 1000 * radius
    run(
        "ffmpeg",
        "-nostdin",
        "-y",
        "-i",
        src,
        "-filter_complex",
        "format=gbrp,split=3[a][b][c];[b]colorlevels=rimin=.42:gimin=.42:bimin=.42,gblur=sigma=%.1f[b1];[c]colorlevels=rimin=.5:gimin=.5:bimin=.5,gblur=sigma=%.1f[c1];"
        "[a][b1]blend=all_mode=screen:all_opacity=%.2f[d];[d][c1]blend=all_mode=screen:all_opacity=%.2f"
        % (6 * h, 26 * h, amount, amount * 0.9),
        "-map_metadata",
        "-1",
        out,
    )
    return out


def webp(src, folder, name, limit_kb, alpha=False):
    """Encode without metadata; lower the quality until the file fits."""
    folder = args.out or folder
    os.makedirs(folder, exist_ok=True)
    dst = os.path.join(folder, name + ".webp")
    for q in (90, 86, 82, 76, 70, 62, 54, 45):
        run(
            "cwebp",
            "-quiet",
            "-m",
            "6",
            "-q",
            str(q),
            "-metadata",
            "none",
            *(["-alpha_q", "90"] if alpha else []),
            src,
            "-o",
            dst
        )
        if os.path.getsize(dst) <= limit_kb * 1000:
            break
    note(os.path.relpath(dst, ROOT) if not args.out else name, os.path.getsize(dst) // 1000, "kB, quality", q)


# pictures
MAPS = {  # level: mood changes and island order from front to back
    1: dict(order="abcd", sun_x=-9, sun=1.9, change={}),
    2: dict(
        order="cadb",
        sun_x=10,
        sun=1.6,
        change=dict(
            sky=[
                (0, "#ff9a5c"),
                (0.03, "#d9645c"),
                (0.09, "#8f3f7c"),
                (0.2, "#472b86"),
                (0.4, "#1e1a58"),
                (1, "#090e2c"),
            ],
            stars=0.7,
            rim=("#ff8a60", 1.8),
        ),
    ),
    3: dict(
        order="dbac",
        sun_x=0,
        sun=1.5,
        change=dict(
            sky=[
                (0, "#ee7a5e"),
                (0.025, "#c4506a"),
                (0.07, "#7d3a80"),
                (0.15, "#412a78"),
                (0.32, "#1d1a55"),
                (0.6, "#0d1138"),
                (1, "#070a26"),
            ],
            stars=1.0,
            rim=("#ff8f7a", 1.6),
        ),
    ),
}
SPOTS = [(-2.35, 0, 14), (3.1, 7.6, -14), (-4.1, 14.8, 16), (4.6, 23.5, -14)]


def map_still(level):
    start((1080, 1600), 110)
    cfg = MAPS[level]
    mood = {**MOODS[args.mood], **(cfg["change"] if args.mood == "sunset" else {})}
    load_world()
    lagoon(mood, cfg["sun_x"], 75, cfg["sun"], 1.5)
    tint(mood)
    for (x, y, rz), k in zip(SPOTS, cfg["order"]):
        place("island." + k, x, y, 0, rz)
    x, y, rz = SPOTS[cfg["order"].index("b")]  # the car is parked on the pavilion terrace, right of the standing area
    v = Matrix.Rotation(D(rz), 4, "Z") @ Vector((1.42, -1.17, 0.56))
    place("car", x + v.x, y + v.y, v.z, rz + 48, 0.5)
    # route of light points between the islands
    for (x0, y0, _), (x1, y1, _) in zip(SPOTS, SPOTS[1:]):
        for i in range(1, 8):
            t = i / 8
            x, y = x0 + (x1 - x0) * t + math.sin(math.pi * t) * (0.9 if x1 > x0 else -0.9), y0 + (y1 - y0) * t
            if min(math.dist((x, y), s[:2]) for s in SPOTS) < 3.2:
                continue
            place("coin", x, y, 0.06, 0, 0.9)
    rnd = random.Random(level)
    for n, x, y, z, rz, s in (
        ("flamingo.a", 2.0, -2.0, -0.12, -30, 1.1),
        ("flamingo.neon", 3.5, -0.6, 0, 62, 1.1),
        ("flamingo.float", 4.3, -2.9, 0, -25, 0.85),
        ("boat", -4.9, 7.6, 0, 50, 1),
        ("buoy", 5.9, 1.4, 0, 0, 1),
        ("boat", 7.6, 16.6, 0, -60, 1),
        ("neon.arch", 0, 38, 0, 0, 1.7),
    ):
        place(n, x, y, z, rz + rnd.uniform(-10, 10) * (n != "neon.arch"), s)
    cam = camera((0, -13.6, 13.6), (0, 18.4, 0), 41)
    cam.data.sensor_fit = "HORIZONTAL"
    bpy.context.view_layer.update()
    anchors = []
    for (x, y, _), k in zip(SPOTS, cfg["order"]):
        v = world_to_camera_view(bpy.context.scene, cam, Vector((x, y - 1.2, 0.5)))
        anchors.append(dict(island=k, x=round(v.x, 4), y=round(1 - v.y, 4)))
    webp(glow(render("map-%d" % level)), IMG, "map-%d" % level, 245)
    return anchors


def fireworks(center, r, mat_names, seed, n=26):
    """Burst of short glowing trails, built with the neon tubes of the world builder."""
    rnd = random.Random(seed)
    t = W.Template("firework%d" % seed)
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n
        a = i * 2.39996
        d = Vector((math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z))
        k = rnd.uniform(0.82, 1.05)
        g = Vector((0, 0, -0.22 * r))
        P = [tuple(Vector(center) + d * r * k * u + g * u * u) for u in (0.45, 0.65, 0.85, 1)]
        t.tube(rnd.choice(mat_names), P, [0.008 * r, 0.016 * r, 0.022 * r, 0.012 * r], seg=5)
        t.ball(mat_names[0], P[-1], 0.03 * r, seg=6, rings=4)
    t.done()


def reward_still():
    start((1200, 900), 128)
    mood = MOODS[args.mood]
    W.make_materials()
    load_world()
    fireworks((-5.5, 9, 6.0), 1.75, ["neon.turquoise", "neon.cyan"], 1)
    fireworks((5.8, 10, 6.2), 1.85, ["neon.gold", "neon.orange"], 2)
    fireworks((9.3, 20, 5.6), 1.5, ["neon.orange", "neon.pink"], 3, 20)
    lagoon(mood, 0, 55, 1.5, 1.35)
    tint(mood)
    place("island.finale", 0, 1.9, -0.35, 0, 1.5)
    place("chest", -0.32, -0.55, 0.47, 8, 1.0, lid=68)
    place("trophy", -1.36, -0.75, 0.47, 12, 0.85)
    rnd = random.Random(4)
    for x, y in (
        (-0.75, -1.45),
        (-0.35, -1.62),
        (0.1, -1.5),
        (0.45, -1.66),
        (0.95, -1.42),
        (0.72, -1.2),
        (1.3, -1.28),
        (-0.15, -1.28),
        (2.0, -1.1),
    ):
        c = place("coin", x - 0.75, y, 0.5, 0, 0.55)
        c.rotation_euler = (D(90 + rnd.uniform(-5, 5)), 0, rnd.uniform(0, 6))
    place("car", 1.75, 0.75, 0.47, -15, 0.8)
    kr = load_kroko("cheer3", 0.42, ("gear.shades",))
    if kr:
        kr.location, kr.rotation_euler, kr.scale = (-2.2, -0.2, 0.47), (0, 0, D(14)), (1.12,) * 3
    light((-3, -8, 5), (0, 0, 1), "#ffe2c0", 300, 4)
    camera((0.1, -10.6, 2.9), (0, 0, 2.35), 45)
    webp(glow(render("reward")), IMG, "reward", 245)


def kroko_still():
    start((1000, 1200), 128, transparent=True)
    kr = load_kroko("idle", 0.0, ("gear.shades",))
    if not kr:
        return
    sky(MOODS[args.mood], 0.35)
    light((-3.5, -5, 4.5), (0, 0, 1.1), "#ffeeda", 330, 3)
    light((4, -2.5, 2.5), (0, 0, 1.1), "#7fd8ff", 150, 3)
    light((-2.5, 3.5, 3.5), (0, 0, 1.2), "#19e3d6", 330, 2)
    light((3, 3.5, 3), (0, 0, 1.2), "#ff8a3d", 330, 2)
    camera((-3.6, -6.8, 1.6), (0.0, 0, 1.0), 85)
    src = render("kroko")
    # crop to the visible part with a small margin
    im = bpy.data.images.load(src)
    w, h = im.size
    import numpy as np

    A = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(A)
    ys, xs = np.nonzero(A.reshape(h, w, 4)[::-1, :, 3] > 0.02)
    if len(xs) == 0:
        note("kroko picture is empty")
        return
    x0, x1, y0, y1 = max(0, xs.min() - 12), min(w, xs.max() + 13), max(0, ys.min() - 12), min(h, ys.max() + 13)
    if xs.min() == 0 or ys.min() == 0 or xs.max() == w - 1 or ys.max() == h - 1:
        note("WARNING: kroko touches the picture edge")
    out = os.path.join(TMP, "kroko-crop.png")
    run("ffmpeg", "-nostdin", "-y", "-i", src, "-vf", "crop=%d:%d:%d:%d" % (x1 - x0, y1 - y0, x0, y0), out)
    webp(out, IMG, "kroko", 245, True)


def icon_still():
    """The app icon: Kroko laughing in front of the striped sun."""
    import base64

    start((800, 800), 96, transparent=True)
    if not load_kroko("open", 0.5, ("gear.shades",)):
        return
    sky(MOODS["sunset"], 0.35)
    for at, color, power, size in (
        ((-3.5, -5, 4.5), "#ffeeda", 420, 3),
        ((4, -2.5, 2.5), "#ff5fb0", 220, 3),
        ((-2.5, 3.5, 3.5), "#19e3d6", 620, 2),
        ((3, 3.5, 3), "#ff8a3d", 620, 2),
    ):
        light(at, (0, 0, 1.74), color, power, size)
    camera((-3.0, -7.2, 1.35), (0.04, -0.2, 1.74), 330)
    head = base64.b64encode(open(render("icon"), "rb").read()).decode()
    stops = lambda *c: "".join('<stop offset="%s" stop-color="%s"/>' % q for q in c)
    down = '<linearGradient id="%s" x2="%d" y2="1">%s</linearGradient>'
    cx, cy, r = 306, 212, 170
    gaps = "".join(
        '<rect y="%d" width="512" height="%d"/>' % (cy + r * a, h)
        for a, h in ((-0.05, 6), (0.15, 9), (0.37, 12), (0.6, 15), (0.84, 18))
    )

    def svg(edge):
        clip = '<rect x="12" y="12" width="488" height="488" rx="112"/>' if edge else '<rect width="512" height="512"/>'
        ring = '<rect x="19" y="19" width="474" height="474" rx="105" fill="none" stroke="url(#edge)" stroke-width="14"/>'
        return (
            '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512"><defs>'
            + down % ("sky", 0, stops((0, "#120f45"), (0.4, "#4b2590"), (0.75, "#c03c86"), (1, "#ff8a5c")))
            + down % ("sun", 0, stops((0, "#fff06a"), (0.5, "#ffa03f"), (1, "#ff3f8e")))
            + down % ("edge", 1, stops((0, "#5dfff0"), (0.5, "#1bc6ea"), (1, "#ff5fb0")))
            + '<radialGradient id="halo"><stop offset=".6" stop-color="#ffb14a" stop-opacity=".55"/>'
            + '<stop offset="1" stop-color="#ffb14a" stop-opacity="0"/></radialGradient>'
            + '<filter id="line"><feMorphology in="SourceAlpha" operator="dilate" radius="5" result="d"/>'
            + '<feFlood flood-color="#140f3c"/><feComposite in2="d" operator="in" result="o"/>'
            + '<feMerge><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
            + '<clipPath id="clip">%s</clipPath><mask id="gaps"><rect width="512" height="512" fill="#fff"/>%s</mask></defs>'
            % (clip, gaps)
            + '<g clip-path="url(#clip)"><rect width="512" height="512" fill="url(#sky)"/>'
            + '<circle cx="%d" cy="%d" r="%d" fill="url(#halo)"/>' % (cx, cy, r * 1.45)
            + '<circle cx="%d" cy="%d" r="%d" fill="url(#sun)" mask="url(#gaps)"/>' % (cx, cy, r)
            + '<image x="-34" y="-112" width="740" height="740" filter="url(#line)" xlink:href="data:image/png;base64,%s"/></g>'
            % head
            + (ring if edge else "")
            + "</svg>"
        )

    out = args.out or os.path.join(ROOT, "public")
    # iOS cuts the corners itself, so its picture fills the square
    for name, size, edge in (("icon-512", 512, True), ("favicon", 96, True), ("apple-touch-icon", 180, False)):
        src = os.path.join(TMP, name + ".svg")
        with open(src, "w") as f:
            f.write(svg(edge))
        run("rsvg-convert", "-w", str(size), src, "-o", os.path.join(out, name + ".png"))


def gear_stills():
    """One small picture per wearable part, cut out of the character model. "mirror" is the pair of shades with golden lenses."""
    import numpy as np

    SHOW = {  # part: direction the camera looks from
        "headphones": (-0.75, -1, 0.25),
        "cap": (-0.8, -1, 0.3),
        "chain": (-0.15, -1, 0.25),
        "mirror": (-0.45, -1, 0.2),
        "jacket2": (-0.25, -1, 0.12),
        "crown": (-0.4, -1, 0.35),
    }
    for name, look in SHOW.items():
        start((360, 360), 96, transparent=True)
        part = "gear.shades" if name == "mirror" else "gear." + name
        if not load_kroko("idle", 0.0, (part,)):
            return
        own = [o for o in bpy.data.objects if o.type == "MESH" and o.name.split(".0")[0].startswith(part)]
        for o in bpy.data.objects:
            if o.type == "MESH" and o not in own:
                o.hide_render = True
        if not own:
            note("no", part, "in kroko.glb")
            continue
        if name == "mirror":
            for o in own:
                for s in o.material_slots:
                    note("shades material", s.material.name)
                    if "lens" in s.material.name:
                        b = principled(s.material)
                        for l in list(b.inputs["Base Color"].links):
                            s.material.node_tree.links.remove(l)
                        b.inputs["Base Color"].default_value = (*lin("#ffb928"), 1)
                        b.inputs["Metallic"].default_value, b.inputs["Roughness"].default_value = 0.55, 0.25
        bpy.context.view_layer.update()
        deps, P = bpy.context.evaluated_depsgraph_get(), []
        for o in own:
            e = o.evaluated_get(deps)
            P += [e.matrix_world @ v.co for v in e.to_mesh().vertices]
        A = np.array([tuple(p) for p in P])
        c = Vector((A.min(0) + A.max(0)) / 2)
        d = Vector(look).normalized()
        side = d.cross(Vector((0, 0, 1))).normalized()
        up = side.cross(d)
        flat = [np.array([(Vector(p) - c).dot(a) for p in A]) for a in (side, up)]
        c += side * float(flat[0].max() + flat[0].min()) / 2 + up * float(flat[1].max() + flat[1].min()) / 2
        size = max(float(np.ptp(f)) for f in flat)
        w = bpy.data.worlds.new("plain")
        bpy.context.scene.world = w
        w.use_nodes = True
        bg = next(q for q in w.node_tree.nodes if q.type == "BACKGROUND")
        bg.inputs[0].default_value, bg.inputs[1].default_value = (*lin("#f4f1ff"), 1), 0.75
        for at, color, power in (
            ((-3, -5, 4), "#fff2e0", 1),
            ((4, -3, 1.5), "#8fdcff", 0.55),
            ((-2, 4, 3), "#19e3d6", 0.8),
            ((3, 3, 3), "#ff8a3d", 0.8),
        ):
            light(c + Vector(at) * size, c, color, 330 * power * size * size, 2.5 * size)
        camera(c + d * size * 6, c, ortho=size * 1.1)
        webp(render("gear-" + name), IMG, "gear-" + name, 12, True)


def sheet():
    """Contact sheet: each template alone, plain light without bounced neon, close to the look in the engine."""
    names = [
        "island.a",
        "island.b",
        "island.c",
        "island.d",
        "island.finale",
        "skyline",
        "palm.a",
        "palm.b",
        "flamingo.a",
        "flamingo.b",
        "flamingo.neon",
        "flamingo.float",
        "sun",
        "car",
        "car",
        "neon.arch",
        "neon.palm",
        "neon.wave",
        "lamp",
        "chest",
        "trophy",
        "boat",
        "buoy",
        "crate",
        "coin",
        "ramp",
        "chest",
    ]
    tiles = []
    for i, n in enumerate(names):
        sc = start((480, 440), engine="BLENDER_EEVEE")
        sc.render.resolution_percentage = 100
        load_world()
        o = place(n, lid=70 if i == len(names) - 1 else 0)
        w = bpy.data.worlds.new("w")
        sc.world = w
        w.use_nodes = True
        bg = next(q for q in w.node_tree.nodes if q.type == "BACKGROUND")
        bg.inputs[0].default_value, bg.inputs[1].default_value = (*lin("#2a2660"), 1), 1
        sunlight((0.5, 0.8, -0.8), "#cfc6ff", 2.4)
        sunlight((-0.4, -0.8, -0.4), "#ff9a60", 1.6)
        bpy.context.view_layer.update()
        P = [q.matrix_world @ Vector(c) for q in [o, *o.children] for c in q.bound_box]
        lo, hi = (Vector([f(p[k] for p in P) for k in range(3)]) for f in (min, max))
        c, r = (lo + hi) / 2, (hi - lo).length / 2
        d = Vector(
            (-0.7, 1, 0.4)
            if i == 13
            else (
                (0, -1, 0.12)
                if n in ("sun", "skyline")
                else (0.42, -1, 0.62) if n.startswith("island") else (0.55, -1, 0.38)
            )
        ).normalized()
        camera(c + d * r * 6, c, ortho=max(r * (1.95 if n.startswith("island") else 2.05), 0.1))
        bpy.context.scene.camera.data.clip_end = r * 20
        tiles.append(render("tile%02d" % i))
    out = os.path.join(TMP, "sheet.png")
    run("ffmpeg", "-nostdin", "-y", "-i", os.path.join(TMP, "tile%02d.png"), "-vf", "tile=6x5", "-frames:v", "1", out)
    webp(out, os.path.join(SHOTS, "world"), "templates", 600)


todo = args.only.split(",")
anchors = {}
for lv in (1, 2, 3):
    if "maps" in todo or "map%d" % lv in todo:
        anchors["map-%d" % lv] = map_still(lv)
if len(anchors) == 3:  # where the islands sit in the stills, as fractions of width and height
    with open(os.path.join(args.out or IMG, "map-anchors.json"), "w") as f:
        json.dump(anchors, f, indent=1)
if "reward" in todo:
    reward_still()
if "kroko" in todo:
    kroko_still()
if "icon" in todo:
    icon_still()
if "gear" in todo:
    gear_stills()
if "sheet" in todo:
    sheet()
