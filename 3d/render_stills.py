# Renders the stills in public/img/ and the review pictures in shots/ from the GLB files.
# Usage: Blender -b --factory-startup -P 3d/render_stills.py -- [--mood night|sunset|mix] [--only NAME,...] [--out DIR] [--fast]
#   NAME: maps, map1, map2, map3, reward, kroko (default: these, the shipped stills)
#         sheet, scene (review pictures in shots/world/), variants, world-b, flamingos (candidates in shots/variants/)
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
MODELS, IMG, SHOTS = (os.path.join(ROOT, *p) for p in (("public", "models"), ("public", "img"), ("shots",)))

# ------------------------------------------------------------ moods: sky, neon, sun and light in one place
# sky: (height above the horizon 0..1, colour); neon: overrides by material name; sun: seven bands, top to bottom.
MOODS = {
    "night": dict(
        sky=[(0, "#0e5a78"), (.05, "#0d3a66"), (.16, "#0c2150"), (.45, "#081030"), (1, "#040719")], stars=1.0,
        neon=dict(orange="#38b6ff", gold="#8ff3ea", pink="#19e3d6", window="#ffc27a"),
        sun=("#e9fffb", "#bff7f1", "#8fece9", "#5fd9e6", "#3bbfe6", "#2a9fdc", "#2280c8"), sun_scale=.62,
        water="#04122e", key=("#8fb8ff", 1.0), rim=("#2fd8e0", 1.5), haze="#0d3a66"),
    "sunset": dict(
        sky=[(0, "#ff8f62"), (.03, "#f4714c"), (.075, "#b9485f"), (.14, "#70357c"), (.25, "#3d2877"), (.5, "#1c174c"), (1, "#0b1030")], stars=.35,
        neon={},
        sun=W.SUN, sun_scale=1.0,
        water="#120f38", key=("#b7a6ff", 1.0), rim=("#ff9a50", 2.4), haze="#a14a55"),
    "mix": dict(
        sky=[(0, "#c4468c"), (.035, "#7d378c"), (.10, "#472a82"), (.28, "#221a5c"), (.7, "#101440"), (1, "#080c28")], stars=.7,
        neon=dict(orange="#ff4f9a", gold="#19e3d6", pink="#ff4f9a", window="#ffb35c"),
        sun=("#ffd84f", "#ffc053", "#ff9f5c", "#ff7f6a", "#ff6480", "#ff4f9a", "#d9459f"), sun_scale=.8,
        water="#0d1038", key=("#a9b4ff", 1.0), rim=("#ff7ab0", 1.7), haze="#6a2f86"),
}

ap = argparse.ArgumentParser()
ap.add_argument("--mood", choices=list(MOODS), default="sunset")
ap.add_argument("--only", default="maps,reward,kroko")
ap.add_argument("--out", help="write everything to this folder instead")
ap.add_argument("--fast", action="store_true", help="fewer samples for a quick look")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
TMP = tempfile.mkdtemp(prefix="stills-")
TPL = {}


def note(*a): print("STILLS", *a, flush=True)


# ------------------------------------------------------------ scene setup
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
            p.compute_device_type = "METAL"; p.get_devices()
            for d in p.devices: d.use = True
            c.device = "GPU"
        except Exception as e:
            note("rendering on the CPU:", e)
    return sc


def load_world():
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, "world.glb"))
    for o in set(bpy.data.objects) - before:
        if o.parent is None: TPL[o.name] = o
    for o in list(set(bpy.data.objects) - before):
        for c in list(o.users_collection): c.objects.unlink(o)


def place(name, x=0, y=0, z=0, rz=0, s=1.0, lid=0):
    def copy(o, parent=None):
        n = o.copy()
        bpy.context.scene.collection.objects.link(n)
        if parent: n.parent = parent
        for c in o.children:
            k = copy(c, n)
            if c.name.endswith(".lid"):
                k.rotation_mode = "XYZ"; k.rotation_euler = (D(-lid), 0, 0)
        return n
    n = copy(TPL[name])
    n.rotation_mode = "XYZ"
    n.location, n.rotation_euler, n.scale = (x, y, z), (0, 0, D(rz)), (s, s, s)
    return n


def principled(m): return next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)


def tint(mood, glow=4.0):
    """Recolour neon materials by name and let them light their surroundings more than the camera sees."""
    for m in bpy.data.materials:
        key = m.name.split(".")
        if key[0] != "neon" or not m.use_nodes: continue
        k = key[1]
        h = mood["sun"][int(k[3])] if k.startswith("sun") else mood["neon"].get(k, W.NEON.get(k))
        b = principled(m)
        b.inputs["Emission Color"].default_value = (*lin(h), 1)
        nt = m.node_tree
        lp, ma = nt.nodes.new("ShaderNodeLightPath"), nt.nodes.new("ShaderNodeMath")
        ma.operation = "MULTIPLY_ADD"
        ma.inputs[1].default_value, ma.inputs[2].default_value = (.4 if k in ("pool", "window") or k.startswith("sun") else 1) * glow, 1.05
        nt.links.new(lp.outputs["Is Diffuse Ray"], ma.inputs[0])
        nt.links.new(ma.outputs[0], b.inputs["Emission Strength"])


def sky(mood, strength=1.0):
    w = bpy.data.worlds.new("sky"); bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree; N, L = nt.nodes, nt.links
    bg = next(n for n in N if n.type == "BACKGROUND")
    tc, sx, cr = N.new("ShaderNodeTexCoord"), N.new("ShaderNodeSeparateXYZ"), N.new("ShaderNodeValToRGB")
    L.new(tc.outputs["Generated"], sx.inputs[0]); L.new(sx.outputs["Z"], cr.inputs[0])
    e = cr.color_ramp.elements
    st = mood["sky"]
    e[0].position, e[0].color = 0, (*lin(st[0][1]), 1)
    e[1].position, e[1].color = 1, (*lin(st[-1][1]), 1)
    for p, h in st[1:-1]:
        q = e.new(p); q.color = (*lin(h), 1)
    # sparse stars, only high above the horizon
    vo, lt, mx, ad, up = N.new("ShaderNodeTexVoronoi"), N.new("ShaderNodeMath"), N.new("ShaderNodeMath"), N.new("ShaderNodeMix"), N.new("ShaderNodeMapRange")
    vo.inputs["Scale"].default_value = 95
    lt.operation, lt.inputs[1].default_value = "LESS_THAN", .075
    up.inputs["From Min"].default_value, up.inputs["From Max"].default_value = .10, .45
    mx.operation = "MULTIPLY"
    ad.data_type, ad.blend_type = "RGBA", "ADD"
    rgba = [s for s in ad.inputs if s.type == "RGBA"]
    L.new(tc.outputs["Generated"], vo.inputs["Vector"]); L.new(vo.outputs["Distance"], lt.inputs[0])
    L.new(sx.outputs["Z"], up.inputs["Value"]); L.new(lt.outputs[0], mx.inputs[0]); L.new(up.outputs[0], mx.inputs[1])
    L.new(mx.outputs[0], ad.inputs[0]); L.new(cr.outputs[0], rgba[0])
    v = mood["stars"]; rgba[1].default_value = (v, v, v, 1)
    L.new(next(s for s in ad.outputs if s.type == "RGBA"), bg.inputs["Color"])
    bg.inputs["Strength"].default_value = strength


def water(mood):
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 120, 0))
    o = bpy.context.object
    m = bpy.data.materials.new("water"); m.use_nodes = True
    nt = m.node_tree; b = principled(m)
    b.inputs["Base Color"].default_value = (*lin(mood["water"]), 1)
    b.inputs["Roughness"].default_value, b.inputs["IOR"].default_value = .09, 1.45
    tc, mp, no, bu = (nt.nodes.new("ShaderNode" + x) for x in ("TexCoord", "Mapping", "TexNoise", "Bump"))
    mp.inputs["Scale"].default_value = (.55, 1.5, 1)
    no.inputs["Scale"].default_value, no.inputs["Detail"].default_value = 1.5, 3
    bu.inputs["Strength"].default_value, bu.inputs["Distance"].default_value = .15, .2
    nt.links.new(tc.outputs["Object"], mp.inputs[0]); nt.links.new(mp.outputs[0], no.inputs["Vector"])
    nt.links.new(no.outputs[0], bu.inputs["Height"]); nt.links.new(bu.outputs[0], b.inputs["Normal"])
    o.data.materials.append(m)


def light(loc, target, color, power, size=8.0):
    d = bpy.data.lights.new("l", "AREA"); d.energy, d.size, d.color = power, size, lin(color)
    o = bpy.data.objects.new("l", d); bpy.context.scene.collection.objects.link(o)
    o.location, o.visible_glossy = loc, False
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o


def sunlight(direction, color, power, angle=8):
    d = bpy.data.lights.new("s", "SUN"); d.energy, d.angle, d.color = power, D(angle), lin(color)
    o = bpy.data.objects.new("s", d); bpy.context.scene.collection.objects.link(o)
    o.visible_glossy = False   # no glitter path; the disc itself mirrors in the water
    o.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()


def camera(loc, target, lens=50, ortho=None):
    d = bpy.data.cameras.new("c"); d.lens, d.clip_end = lens, 500
    if ortho: d.type, d.ortho_scale = "ORTHO", ortho
    o = bpy.data.objects.new("c", d); bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = o
    bpy.context.view_layer.update()
    return o


def lagoon(mood, sun_x=0.0, far=62, sun_size=2.4, sky_size=1.75, lift=-1.2):
    """Everything around the islands: sky, water, skyline, sun and light."""
    sky(mood); water(mood)
    place("skyline", 0, far, 0, 0, sky_size)
    s = sun_size * mood["sun_scale"]
    place("sun", sun_x, far + 25, lift * s, 0, s)
    c, p = mood["key"]; sunlight((.45, .8, -.75), c, 1.5 * p, 12)
    c, p = mood["rim"]; sunlight((-.15, -.9, -.32), c, 1.1 * p, 6)


# ------------------------------------------------------------ character
def load_kroko(clip="idle", t=.5, gear=()):
    """Import Kroko in the pose of a clip at relative time t. Returns the root object or None."""
    path = os.path.join(MODELS, "kroko.glb")
    if not os.path.exists(path):
        note("kroko.glb is missing, picture without the character"); return None
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = set(bpy.data.objects) - before
    rig = next((o for o in new if o.type == "ARMATURE"), None)
    for o in new:
        if o.name.startswith("gear.") and o.name not in gear: o.hide_render = True
    for g in gear:
        if g not in {o.name for o in new}: note("no", g, "in kroko.glb")
    acts = {a.name.split("_kroko")[0].split("|")[-1]: a for a in bpy.data.actions}
    if rig:
        ad = rig.animation_data or rig.animation_data_create()
        for tr in list(ad.nla_tracks): ad.nla_tracks.remove(tr)
        a = acts.get(clip) or acts.get("wave") or acts.get("idle")
        if clip not in acts: note("no clip", clip, "- using", a.name if a else "the rest pose")
        if a:
            ad.action = a
            if getattr(a, "slots", None): ad.action_slot = a.slots[0]
            f0, f1 = a.frame_range
            bpy.context.scene.frame_set(round(f0 + (f1 - f0) * t))
    roots = [o for o in new if o.parent is None]
    root = bpy.data.objects.new("kroko.root", None)
    bpy.context.scene.collection.objects.link(root)
    for o in roots: o.parent = root
    return root


# ------------------------------------------------------------ output
def run(*cmd): subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def render(name):
    p = os.path.join(TMP, name + ".png")
    bpy.context.scene.render.filepath = p
    bpy.ops.render.render(write_still=True)
    return p


def glow(src, amount=.55, radius=1.0):
    """Bloom: blur the bright parts at two radii and screen them over the picture."""
    out = src[:-4] + "-glow.png"
    h = bpy.context.scene.render.resolution_y * bpy.context.scene.render.resolution_percentage / 100 / 1000 * radius
    run("ffmpeg", "-nostdin", "-y", "-i", src, "-filter_complex",
        "format=gbrp,split=3[a][b][c];[b]colorlevels=rimin=.42:gimin=.42:bimin=.42,gblur=sigma=%.1f[b1];[c]colorlevels=rimin=.5:gimin=.5:bimin=.5,gblur=sigma=%.1f[c1];"
        "[a][b1]blend=all_mode=screen:all_opacity=%.2f[d];[d][c1]blend=all_mode=screen:all_opacity=%.2f" % (6 * h, 26 * h, amount, amount * .9), "-map_metadata", "-1", out)
    return out


def webp(src, folder, name, limit_kb, alpha=False):
    """Encode without metadata; lower the quality until the file fits."""
    folder = args.out or folder
    os.makedirs(folder, exist_ok=True)
    dst = os.path.join(folder, name + ".webp")
    for q in (90, 86, 82, 76, 70, 62, 54, 45):
        run("cwebp", "-quiet", "-m", "6", "-q", str(q), "-metadata", "none", *(["-alpha_q", "90"] if alpha else []), src, "-o", dst)
        if os.path.getsize(dst) <= limit_kb * 1000: break
    note(os.path.relpath(dst, ROOT) if not args.out else name, os.path.getsize(dst) // 1000, "kB, quality", q)


# ------------------------------------------------------------ pictures
MAPS = {   # level: mood changes and island order from front to back
    1: dict(order="abcd", sun_x=-9, sun=1.9, change={}),
    2: dict(order="cadb", sun_x=10, sun=1.6, change=dict(sky=[(0, "#ff9a5c"), (.03, "#d9645c"), (.09, "#8f3f7c"), (.2, "#472b86"), (.4, "#1e1a58"), (1, "#090e2c")], stars=.7, rim=("#ff8a60", 1.8))),
    3: dict(order="dbac", sun_x=0, sun=1.5, change=dict(sky=[(0, "#ee7a5e"), (.025, "#c4506a"), (.07, "#7d3a80"), (.15, "#412a78"), (.32, "#1d1a55"), (.6, "#0d1138"), (1, "#070a26")], stars=1.0, rim=("#ff8f7a", 1.6))),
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
    x, y, rz = SPOTS[cfg["order"].index("b")]   # the car is parked on the pavilion terrace, right of the standing area
    v = Matrix.Rotation(D(rz), 4, "Z") @ Vector((1.42, -1.17, .56))
    place("car", x + v.x, y + v.y, v.z, rz + 48, .5)
    # route of light points between the islands
    for (x0, y0, _), (x1, y1, _) in zip(SPOTS, SPOTS[1:]):
        for i in range(1, 8):
            t = i / 8
            x, y = x0 + (x1 - x0) * t + math.sin(math.pi * t) * (.9 if x1 > x0 else -.9), y0 + (y1 - y0) * t
            if min(math.dist((x, y), s[:2]) for s in SPOTS) < 3.2: continue
            place("coin", x, y, .06, 0, .9)
    rnd = random.Random(level)
    for n, x, y, z, rz, s in (("flamingo.a", 2.0, -2.0, -.12, -30, 1.1), ("flamingo.neon", 3.5, -.6, 0, 62, 1.1), ("flamingo.float", 4.3, -2.9, 0, -25, .85), ("boat", -4.9, 7.6, 0, 50, 1),
                              ("buoy", 5.9, 1.4, 0, 0, 1), ("boat", 7.6, 16.6, 0, -60, 1), ("neon.arch", 0, 38, 0, 0, 1.7)):
        place(n, x, y, z, rz + rnd.uniform(-10, 10) * (n != "neon.arch"), s)
    cam = camera((0, -13.6, 13.6), (0, 18.4, 0), 41)
    cam.data.sensor_fit = "HORIZONTAL"
    bpy.context.view_layer.update()
    anchors = []
    for (x, y, _), k in zip(SPOTS, cfg["order"]):
        v = world_to_camera_view(bpy.context.scene, cam, Vector((x, y - 1.2, .5)))
        anchors.append(dict(island=k, x=round(v.x, 4), y=round(1 - v.y, 4)))
    webp(glow(render("map-%d" % level)), IMG, "map-%d" % level, 245)
    return anchors


def fireworks(center, r, mat_names, seed, n=26):
    """Burst of short glowing trails, built with the neon tubes of the world builder."""
    rnd = random.Random(seed)
    t = W.Template("firework%d" % seed)
    for i in range(n):
        z = 1 - 2 * (i + .5) / n; a = i * 2.39996
        d = Vector((math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z))
        k = rnd.uniform(.82, 1.05); g = Vector((0, 0, -.22 * r))
        P = [tuple(Vector(center) + d * r * k * u + g * u * u) for u in (.45, .65, .85, 1)]
        t.tube(rnd.choice(mat_names), P, [.008 * r, .016 * r, .022 * r, .012 * r], seg=5)
        t.ball(mat_names[0], P[-1], .03 * r, seg=6, rings=4)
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
    place("island.finale", 0, 1.9, -.35, 0, 1.5)
    place("chest", -.32, -.55, .47, 8, 1.0, lid=68)
    place("trophy", -1.36, -.75, .47, 12, .85)
    rnd = random.Random(4)
    for x, y in ((-.75, -1.45), (-.35, -1.62), (.1, -1.5), (.45, -1.66), (.95, -1.42), (.72, -1.2), (1.3, -1.28), (-.15, -1.28), (2.0, -1.1)):
        c = place("coin", x - .75, y, .5, 0, .55)
        c.rotation_euler = (D(90 + rnd.uniform(-5, 5)), 0, rnd.uniform(0, 6))
    place("car", 1.75, .75, .47, -15, .8)
    kr = load_kroko("cheer3", .42, ("gear.shades",))
    if kr: kr.location, kr.rotation_euler, kr.scale = (-2.2, -.2, .47), (0, 0, D(14)), (1.12,) * 3
    light((-3, -8, 5), (0, 0, 1), "#ffe2c0", 300, 4)
    camera((.1, -10.6, 2.9), (0, 0, 2.35), 45)
    webp(glow(render("reward")), IMG, "reward", 245)


def kroko_still():
    start((1000, 1200), 128, transparent=True)
    kr = load_kroko("wave", .45, ("gear.shades",))
    if not kr: return
    sky(MOODS[args.mood], .35)
    light((-3.5, -5, 4.5), (0, 0, 1.1), "#ffeeda", 330, 3)
    light((4, -2.5, 2.5), (0, 0, 1.1), "#7fd8ff", 150, 3)
    light((-2.5, 3.5, 3.5), (0, 0, 1.2), "#19e3d6", 330, 2)
    light((3, 3.5, 3), (0, 0, 1.2), "#ff8a3d", 330, 2)
    camera((-1.3, -7.6, 1.75), (.0, 0, 1.0), 85)
    src = render("kroko")
    # crop to the visible part with a small margin
    im = bpy.data.images.load(src); w, h = im.size
    import numpy as np
    A = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(A)
    ys, xs = np.nonzero(A.reshape(h, w, 4)[::-1, :, 3] > .02)
    if len(xs) == 0: note("kroko picture is empty"); return
    x0, x1, y0, y1 = max(0, xs.min() - 12), min(w, xs.max() + 13), max(0, ys.min() - 12), min(h, ys.max() + 13)
    if xs.min() == 0 or ys.min() == 0 or xs.max() == w - 1 or ys.max() == h - 1: note("WARNING: kroko touches the picture edge")
    out = os.path.join(TMP, "kroko-crop.png")
    run("ffmpeg", "-nostdin", "-y", "-i", src, "-vf", "crop=%d:%d:%d:%d" % (x1 - x0, y1 - y0, x0, y0), out)
    webp(out, IMG, "kroko", 245, True)


def scene_still(mood_name, folder, name, limit):
    """Landscape view of the lagoon, the picture used to compare moods."""
    start((1400, 900), 128)
    mood = MOODS[mood_name]
    load_world()
    lagoon(mood, 1.0, 62, 2.6, 1.15, -.75)
    tint(mood)
    for a in (("island.b", -5.0, 4.4, 0, 18), ("island.a", 5.3, 3.0, 0, -20), ("island.d", 10.6, 14.5, 0, -14), ("island.c", -12.6, 14.0, 0, 20), ("island.finale", .6, 17.0, 0, 0),
              ("flamingo.a", -.55, -3.6, -.12, 24), ("flamingo.b", .75, -2.9, -.12, -36), ("flamingo.neon", -4.3, -3.3, 0, 66), ("car", -4.05, 2.75, .56, 66, .5), ("flamingo.a", -1.35, -1.6, -.12, 120), ("boat", 1.1, 7.6, 0, -38), ("buoy", -9.6, 5.0, 0, 0), ("buoy", 1.0, 2.2, 0, 0), ("flamingo.float", 3.3, -3.0, 0, 30)):
        place(*a)
    camera((0, -14.5, 5.0), (0, 6, 2.0), 33)
    webp(glow(render(name)), folder, name, limit)


def flamingo_still():
    start((1400, 700), 128)
    mood = {**MOODS["night"], "neon": {}, "sun": W.SUN}
    W.make_materials()
    dark = W.flamingo_dark()
    load_world()
    sky(mood); water(mood); tint(mood)
    place("flamingo.a", -2.3, 0, -.05, 58)
    place("flamingo.neon", 0, 0, -.03, 80)
    dark.location, dark.rotation_euler = (2.3, 0, -.05), (0, 0, D(58))
    for x, c in ((-2.3, "#ffd9c4"), (0, "#8fb0ff"), (2.3, "#9fb0ff")):
        light((x - 1.2, -4.5, 3.6), (x, 0, 1.2), c, 170 if x < 0 else 60, 2)
    light((0, 5, 4), (0, 0, 1), "#38b6ff", 320, 6)
    camera((0, -9.2, 1.75), (0, 0, 1.12), 50)
    webp(glow(render("flamingos")), os.path.join(SHOTS, "variants"), "flamingos", 200)


def sheet():
    """Contact sheet: each template alone, plain light without bounced neon, close to the look in the engine."""
    names = ["island.a", "island.b", "island.c", "island.d", "island.finale", "skyline", "palm.a", "palm.b", "flamingo.a", "flamingo.b", "flamingo.neon", "flamingo.float", "sun", "car", "car",
             "neon.arch", "neon.palm", "neon.wave", "lamp", "chest", "trophy", "boat", "buoy", "crate", "coin", "ramp", "chest"]
    tiles = []
    for i, n in enumerate(names):
        sc = start((480, 440), engine="BLENDER_EEVEE")
        sc.render.resolution_percentage = 100
        load_world()
        o = place(n, lid=70 if i == len(names) - 1 else 0)
        w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
        bg = next(q for q in w.node_tree.nodes if q.type == "BACKGROUND")
        bg.inputs[0].default_value, bg.inputs[1].default_value = (*lin("#2a2660"), 1), 1
        sunlight((.5, .8, -.8), "#cfc6ff", 2.4); sunlight((-.4, -.8, -.4), "#ff9a60", 1.6)
        bpy.context.view_layer.update()
        P = [q.matrix_world @ Vector(c) for q in [o, *o.children] for c in q.bound_box]
        lo, hi = (Vector([f(p[k] for p in P) for k in range(3)]) for f in (min, max))
        c, r = (lo + hi) / 2, (hi - lo).length / 2
        d = Vector((-.7, 1, .4) if i == 13 else (0, -1, .12) if n in ("sun", "skyline") else (.42, -1, .62) if n.startswith("island") else (.55, -1, .38)).normalized()
        camera(c + d * r * 6, c, ortho=max(r * (1.95 if n.startswith("island") else 2.05), .1))
        bpy.context.scene.camera.data.clip_end = r * 20
        tiles.append(render("tile%02d" % i))
    out = os.path.join(TMP, "sheet.png")
    run("ffmpeg", "-nostdin", "-y", "-i", os.path.join(TMP, "tile%02d.png"), "-vf", "tile=6x5", "-frames:v", "1", out)
    webp(out, os.path.join(SHOTS, "world"), "templates", 600)


todo = args.only.split(",")
anchors = {}
for lv in (1, 2, 3):
    if "maps" in todo or "map%d" % lv in todo: anchors["map-%d" % lv] = map_still(lv)
if len(anchors) == 3:   # where the islands sit in the stills, as fractions of width and height
    with open(os.path.join(args.out or IMG, "map-anchors.json"), "w") as f: json.dump(anchors, f, indent=1)
if "reward" in todo: reward_still()
if "kroko" in todo: kroko_still()
if "sheet" in todo: sheet()
if "scene" in todo: scene_still(args.mood, os.path.join(SHOTS, "world"), "scene", 400)
if "world-b" in todo: scene_still("sunset", os.path.join(SHOTS, "variants"), "world-b", 200)   # the chosen mood
if "variants" in todo:
    for q, n in zip("abc", MOODS): scene_still(n, os.path.join(SHOTS, "variants"), "world-" + q, 200)
if "flamingos" in todo or "variants" in todo: flamingo_still()
