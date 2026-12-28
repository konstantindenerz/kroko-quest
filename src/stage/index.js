// The stage: one engine, one full-screen canvas, one world. The camera travels between places in it.
// See CONTRACT.md for the public API. All rectangles are CSS pixels of the window.
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { createCore, clamp, mix, ease } from "./core.js";
import { loadGlb, readTemplates } from "./glb.js";
import { loadTemplates } from "./load.js";
import { chipOf, firstLevel, KEY_PAUSE, LOW } from "./quality.js";
import { EXTRAS, NAMES } from "./extras.js";
import { bounds, Kit } from "./geometry.js";
import { createKroko } from "./kroko.js";
import { createBoard } from "./board.js";
import { createParty, LENGTH } from "./celebrate.js";
import { islandOrder, mapLayout, MODEL, SIGN } from "./layout.js";
import { LOOKS, lookOf, rgb } from "./palette.js";
import { createWorlds } from "./worlds.js";
import { createRider } from "./stunts.js";
import { createGestures } from "./gestures.js";
import { createSharks } from "./sharks.js";
import { themeOf } from "../core/themes.js";

const rand = (a, b) => a + Math.random() * (b - a),
  vec = (x, y, z) => new Vector3(x, y, z);
const FAR = 330; // distance of the town from the map camera
const LEVELS = [0, 3, 5, 8]; // streaks at which the island gets brighter

/** Holds the place of the rescue boat until its code and model are loaded. */
const noRescue = () => ({ speaker: null, tick() {}, reset() {}, pass: () => false });
const BOAT_AFTER = 4000; // ms, so that the boat never competes with the start

async function loadRescue(url) {
  try {
    const [{ createRescue }, models] = await Promise.all([import("./rescue.js"), loadTemplates(url)]);
    return { create: createRescue, models };
  } catch {
    return null;
  }
}

export async function createStage(
  canvas,
  {
    reducedMotion = false,
    baseUrl = "./",
    islands = [],
    first = "",
    look,
    quality,
    model = "",
    lifeguard,
    onError,
  } = {},
) {
  let core = null;
  try {
    // Checked on a spare canvas so that a failure leaves the real one untouched
    const probe = document.createElement("canvas").getContext("webgl2");
    if (!probe) return null;
    const chip = chipOf(probe);
    probe.getExtension("WEBGL_lose_context")?.loseContext();
    const at = (p) => baseUrl.replace(/\/?$/, "/") + "models/" + p;
    // Worlds with island models of their own. Those of the first world are there from the first picture on, the
    // others follow later
    const loadIslands = (id) =>
      islands.includes(id)
        ? loadTemplates(at(`islands-${id}.json`)).catch((e) => {
            onError && onError(e);
            return {};
          })
        : null;
    const cheap = (quality ?? firstLevel({ chip })) >= LOW ? import("./cheap.js") : null,
      body = model || (cheap ? "kroko-lite" : "kroko");
    const [figure, world, own] = await Promise.all([
      loadGlb(at(body + ".json")),
      loadGlb(at("world.json")).then((g) => readTemplates(g)),
      loadIslands(first),
    ]);
    // The lid's wooden bottom lies exactly in the plane of its gold frame; lift it a little so the two do not flicker
    for (const p of world.chest?.kids.lid?.parts || [])
      if (p.mat === "matte")
        p.positions.forEach((v, i) => {
          if (i % 3 === 1 && Math.abs(v) < 0.001) p.positions[i] = 0.006;
        });
    const missing = NAMES.filter((n) => !world[n]);
    if (missing.length) throw new Error(`world.json lacks ${missing.join(", ")}`);
    core = createCore(canvas, { reducedMotion, look, quality, chip, createCheap: (await cheap)?.createCheap });
    if (!core) return null;
    const stage = build(core, canvas, figure, world, reducedMotion, loadIslands, {
      ids: islands,
      first,
      own,
      loadBoat: () => loadRescue(at("rescue.json")),
      lifeguard,
    });
    await core.warm();
    return stage;
  } catch (e) {
    onError ? onError(e) : console.info("Stage unavailable:", e && e.message);
    try {
      core && core.dispose();
    } catch {
      /* engine already gone */
    }
    return null;
  }
}

function build(core, canvas, figure, world, calm, loadIslands, { ids, first, own, loadBoat, lifeguard }) {
  const { rig, props } = core,
    NEON = core.P.hue,
    sizes = {};
  for (const name of NAMES) {
    sizes[name] = bounds(world[name]);
    core.addTemplate(name, world[name]);
  }
  for (const [name, make] of Object.entries(EXTRAS)) core.addTemplate(name, make());
  // Dark outlines of islands for worlds that do not exist yet
  for (const k of ["a", "b", "d"]) {
    const t = world["island." + k];
    core.addTemplate("x.ghost." + k, {
      parts: t.parts.map((p) => ({
        ...p,
        mat: "matte",
        colors: p.positions.flatMap((_, i) => (i % 3 ? [] : [0.17, 0.15, 0.42, 1])),
      })),
    });
  }
  core.addTemplate(
    "x.sand",
    new Kit()
      .lathe(
        [
          [1.5, -0.3],
          [1.35, 0.02],
          [0.7, 0.16],
          [0, 0.18],
        ],
        20,
        { color: "#b98f8a" },
      )
      .done(),
  );
  const kroko = createKroko(core, figure);
  kroko.side = Math.PI / 2; // surf stance: the board points along the local x axis
  kroko.eye = rig.eye;
  const gestures = createGestures({ calm });
  let clock = 0; // real seconds while the stage runs
  for (const t of core.tubes) if (t.ring) t.delay = 0.9;
  for (const m of props.meshes("skyline"))
    if (m.tube) {
      m.tube.gain = 0.75;
      m.tube.delay = 0;
    }
  const neonSize = sizes["flamingo.neon"],
    // the sign may be modelled in side view
    quarter = neonSize.hi[2] - neonSize.lo[2] > neonSize.hi[0] - neonSize.lo[0] ? Math.PI / 2 : 0;
  const tubesOf = (n) =>
    props
      .meshes(n)
      .filter((m) => m.tube)
      .map((m) => m.tube);

  // The lights of the town switch on house by house: their triangles are sorted by house, and only a share is drawn
  const town = props
    .meshes("skyline")
    .filter((m) => m.tube)
    .map((m) => {
      const at = m.getVerticesData("position"),
        ix = m.getIndices(),
        tri = [];
      for (let i = 0; i < ix.length; i += 3) {
        const x = at[ix[i] * 3];
        tri.push([Math.abs(Math.sin(Math.round(x / 2.2) * 12.9898) * 43758.5) % 1, ix[i], ix[i + 1], ix[i + 2]]);
      }
      tri.sort((a, b) => a[0] - b[0]);
      m.setIndices(tri.flatMap((t) => t.slice(1)));
      return { m, n: tri.length };
    });
  // Island models of the active world. Until they are here, and for topics without one, the shared islands stand in.
  const asked = new Set();
  let fresh = false;
  const fetchIslands = (id) => {
    if (!id || asked.has(id)) return;
    asked.add(id);
    // One island per frame
    loadIslands(id)?.then(async (all) => {
      for (const [name, t] of Object.entries(all)) {
        if (!alive) return;
        addIslands({ [name]: t });
        await new Promise((r) => setTimeout(r, 30));
      }
      if (map?.subject === id) fresh = true;
    });
  };
  const addIslands = (all) => {
    for (const [name, t] of Object.entries(all))
      if (name.startsWith("isle.") && !props.has(name)) {
        sizes[name] = bounds(t);
        core.addTemplate(name, t);
      }
  };
  if (own) {
    asked.add(first);
    addIslands(own);
  }
  setTimeout(() => {
    if (alive) ids.forEach(fetchIslands);
  }, 2500);
  // Every model is measured, so that the shore lies where the layout expects it
  const fitOf = (name) => {
    const b = sizes[name];
    return clamp(6.3 / Math.max(b.hi[0] - b.lo[0], b.hi[2] - b.lo[2], 0.1), 0.6, 1.5);
  };
  let lit = 1;
  const lightTown = (u) => {
    if (u === lit) return;
    lit = u;
    for (const { m, n } of town) for (const s of m.subMeshes) s.indexCount = Math.max(3, Math.floor(n * u) * 3);
  };

  // state
  // S is shared with the celebrations
  const scene = { kroko, isles: [], here: null, sway: [], coast: null, ox: 0, beat: 0, stand };
  let mode = "hidden",
    map = null,
    layout = null,
    spots = {},
    drift = [],
    loose = [],
    town3 = [],
    trip = null,
    surf = null,
    surfModule = null, // loaded before the first ride
    camGoal = null,
    cam = null,
    pan = null,
    figureOf = null,
    faceOf = () => "right",
    streak = 0,
    level = 0,
    glowNow = 0,
    sink = 0,
    sinkGoal = 0,
    arrival = null;
  let raf = 0,
    last = 0,
    alive = true,
    lost = false,
    lastAnchors = "",
    lastHead = "",
    headAt = 0,
    hold = 0,
    restless = 0,
    pending = [],
    onHead = null,
    flick = null,
    flickAt = 9,
    intro = null,
    onLand = false,
    titleRect = null,
    keyAt = -1e4,
    rushUntil = 0,
    rush = "";
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 },
    drive = { wait: 5, u: 0, dir: -1, o: null };
  const board = createBoard(core),
    emblem = { mast: "x.mast", shapes: "x.shapes", arch: "neon.arch", palm: "neon.palm", wave: "neon.wave" };

  // light shapes that are reused
  const pick = (list, i) => list[i % list.length];
  const beams = [0, 1, 2, 3].map((i) => {
    const m = core.shape("quad", 0, pick([NEON.turquoise, "#cfe6ff", NEON.orange, NEON.cyan], i));
    m.fx.optional = true;
    return m;
  });
  const columns = [0, 1, 2, 3, 4].map(() => core.shape("quad", 6, NEON.gold)); // halo behind a mastered island
  const lasers = Array.from({ length: 6 }, (_, i) => {
    const m = core.shape(
      "quad",
      0,
      pick([NEON.turquoise, NEON.orange, NEON.cyan, NEON.gold, NEON.turquoise, NEON.pink], i),
    );
    m.fx.optional = true;
    return m;
  });
  const spotsFx = Array.from({ length: 6 }, (_, i) =>
    core.shape("flat", 1, pick([NEON.turquoise, NEON.orange, NEON.cyan, NEON.gold, NEON.cyan, NEON.pink], i)),
  );
  const shine = core.shape("column", 3, "#ffdf8a"),
    aura = core.shape("quad", 6, "#ffcf6a"),
    under = core.shape("flat", 6, NEON.turquoise),
    pool = core.shape("flat", 2, NEON.turquoise),
    crown = core.shape("quad", 6, NEON.turquoise);
  const extra = { lines: core.shape("lines", 4, "#9fe9ff"), halo: core.shape("flat", 6, NEON.cyan) };
  extra.lines.fx.optional = true;
  const heads = [0, 1, 2, 3].map(() => core.shape("quad", 0, "#ffe9b8")); // two pairs of headlight beams
  const dark = () => {
    for (const m of [...beams, ...heads, ...columns, ...lasers, ...spotsFx, shine, aura, under, pool, crown])
      m.fx.a = 0;
  };

  // Glowing ribbon behind the board
  const TRAIL_POINTS = 44,
    trailPositions = new Float32Array(TRAIL_POINTS * 6),
    trailUvs = new Float32Array(TRAIL_POINTS * 4),
    trailIndices = [];
  for (let i = 0; i < TRAIL_POINTS; i++) {
    trailUvs.set([0, i / (TRAIL_POINTS - 1), 1, i / (TRAIL_POINTS - 1)], i * 4);
    if (i < TRAIL_POINTS - 1) trailIndices.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  }
  const ribbon = core.shape(
    { positions: trailPositions, uvs: trailUvs, indices: trailIndices, dynamic: true },
    5,
    NEON.turquoise,
  );
  let pts = [];
  const trail = {
    reset() {
      pts = [];
      ribbon.fx.a = 0;
      ribbon.fx.c = rgb(NEON.turquoise);
    },
    // Course mode: everything behind the board drifts away along +z
    push(x, y, dz, a) {
      for (const p of pts) p.z += dz;
      this.point(x, y, 0.5, a, 0.3);
    },
    point(x, y, z, a, w) {
      const h = pts[0];
      if (!h || Math.hypot(h.x - x, h.y - y, h.z - z) > w * 0.9) pts.unshift({ x, y, z });
      else if (pts.length === 1) Object.assign(h, { x, y, z });
      if (pts.length > TRAIL_POINTS - 1) pts.length = TRAIL_POINTS - 1;
      const all = [{ x, y, z }, ...pts];
      for (let i = 0; i < TRAIL_POINTS; i++) {
        const p = all[Math.min(i, all.length - 1)],
          q = all[Math.min(i + 1, all.length - 1)],
          o = all[Math.max(0, Math.min(i, all.length - 1) - 1)];
        let nx = -(q.z - o.z),
          nz = q.x - o.x;
        const l = Math.hypot(nx, nz) || 1,
          W = w * (1 + i * 0.02);
        nx *= W / l;
        nz *= W / l;
        trailPositions.set([p.x - nx, p.y, p.z - nz, p.x + nx, p.y, p.z + nz], i * 6);
      }
      ribbon.updateVerticesData("position", trailPositions);
      ribbon.fx.a = a;
    },
    drift(x, y, z) {
      for (const p of pts) {
        p.x += x;
        p.y += y;
        p.z += z;
      }
    },
    color(c) {
      ribbon.fx.c = rgb(c);
    },
    fade(dt) {
      ribbon.fx.a = Math.max(0, ribbon.fx.a - dt * 1.6);
    },
  };

  // shared scenery
  core.skyline = (z, s, x = 0, copies = 3) => {
    const w = (sizes.skyline.hi[0] - sizes.skyline.lo[0]) * s * 0.96,
      y = 9.2 / (sizes.skyline.hi[1] || 9.2),
      out = [];
    for (let i = 0; i < copies; i++) {
      const k = i - (copies - 1) / 2;
      out.push(props.put("skyline", { x: x + k * w, y: -0.4, z: z - Math.abs(k) * 12, s, sx: k % 2 ? -1 : 1, sy: y }));
    }
    return out;
  };
  // The white car. Beams lie flat in front of it; pair 0 drives, pair 1 arrives at the celebration.
  const lightsOn = (o, pair, a) => {
    for (const i of [0, 1]) {
      const m = heads[pair * 2 + i],
        x = (i ? 0.55 : -0.55) * o.s,
        z = 1.9 * o.s;
      m.position.set(
        o.x + Math.cos(o.ry) * x + Math.sin(o.ry) * z,
        o.y + 0.32 * o.s,
        o.z - Math.sin(o.ry) * x + Math.cos(o.ry) * z,
      );
      m.rotation.set(Math.PI / 2 - 0.02, o.ry, 0);
      m.scaling.set(1.5 * o.s, 6 * o.s, 1);
      m.fx.a = a;
    }
  };
  // Every now and then it cruises along the coast road below the skyline
  core.traffic = (dt, z, s, half, fresh, x0 = 0) => {
    const y = 0.55 * s;
    if (fresh) drive.road = props.put("x.road", { x: x0, y: y - 0.02, z, s, sx: (half * 2.4) / s });
    if (calm) return;
    drive.wait -= dt;
    if (drive.wait > 0) {
      heads[0].fx.a = heads[1].fx.a = 0;
      if (drive.o && !fresh) {
        drive.o.s = 0.001;
        props.set(drive.o);
        props.turn(drive.o, 0);
      }
      return;
    }
    if (drive.wait + dt > 0) {
      drive.u = 0;
      drive.dir = -drive.dir;
    }
    drive.u += dt / 8;
    const x = x0 + drive.dir * mix(-1.15, 1.15, drive.u) * half,
      o = fresh ? null : drive.o,
      c = { x, y, z: z + 0.3 * s, s, ry: (drive.dir * Math.PI) / 2 };
    if (o) props.set(Object.assign(o, c));
    else drive.o = props.put("car", c);
    props.turn(drive.o, core.time * 9);
    lightsOn(drive.o, 0, 0.55);
    if (drive.u >= 1) drive.wait = rand(14, 24);
  };

  const party = createParty(core, scene, { lasers, spots: spotsFx, shine, aura, beams, lightsOn });

  // One neon ring for the stunts: he jumps over it, or it stands behind him as an arch of light
  const hoop = {
    o: null,
    put(x, z, ry, s, c) {
      if (!this.o) return;
      Object.assign(this.o, { x, y: 0, z, ry, s: Math.max(0.001, s) });
      props.set(this.o);
      for (const t of tubesOf("x.hoop")) core.setTubeColor(t, rgb(c));
    },
    pass(k, yaw, far, c, a) {
      this.put(k.x + Math.cos(yaw) * far * k.s, k.z - Math.sin(yaw) * far * k.s, yaw + Math.PI / 2, 0.72 * k.s * a, c);
    },
    arc(k, yaw, a, c) {
      this.put(k.x, k.z - 1.1 * k.s, 0, 1.75 * k.s * a, c);
    },
    hide() {
      if (this.o && this.o.s > 0.001) this.put(this.o.x, this.o.z, 0, 0, NEON.pink);
    },
  };
  const rider = createRider(core, scene, trail, hoop),
    sharks = createSharks(core, NEON);
  let boardOf = null;

  const rescueView = () => ({
    mode,
    busy: !!(cam || trip || pan || intro),
    layout,
    ox: scene.ox,
    kroko,
    get isles() {
      const masts = loose.filter((o) => o.b.name === "x.mast").map((o) => ({ x: o.x, z: o.z, r: o.s, top: 9 * o.s }));
      const isles = scene.isles.map((o) => ({ x: o.x, z: o.z, r: 3.15 * o.s, top: sizes[o.name].hi[1] * o.prop.s }));
      return isles.concat(masts);
    },
  });
  let rescue = noRescue();
  const boatTimer = setTimeout(
    async () => {
      const boat = await loadBoat();
      if (!boat || !alive) return;
      const { speaker } = rescue;
      rescue = boat.create(core, boat.models, rescueView, { figure: lifeguard });
      rescue.speaker = speaker;
      core.dress();
    },
    calm ? 0 : BOAT_AFTER,
  );

  const worlds = createWorlds(core, scene);
  let onWorlds = null,
    worldInset = {},
    lastMarks = "";

  // the map
  const place = (px, py, L = layout) => {
    // picture point to a point on the water, relative to the bay
    const nx = (px / core.W) * 2 - 1,
      ny = 1 - (py / core.H) * 2,
      t = Math.tan(L.fov / 2),
      p = Math.atan(L.horizon * t),
      c = Math.cos(p),
      s = Math.sin(p),
      dy = Math.min(-0.02, -s + ny * t * c),
      k = L.height / -dy;
    return { x: nx * t * core.aspect * k, z: -(c + ny * t * s) * k, depth: k };
  };
  const seat = (px, py, w, L) => {
    // island whose front edge touches the picture point and that looks w pixels wide
    const t = Math.tan(L.fov / 2),
      a = Math.atan(L.horizon * t),
      f = place(px, py, L);
    let s = 1,
      p = f;
    for (let i = 0; i < 6; i++) {
      s = ((w / core.W) * 2 * t * core.aspect * p.depth) / 6.3;
      const z = f.z - 3.15 * s,
        depth = L.height * Math.sin(a) - z * Math.cos(a);
      p = { x: ((px / core.W) * 2 - 1) * t * core.aspect * depth, z, depth };
    }
    return { ...p, s };
  };

  function buildMap(old) {
    // old: islands of the bay that is being left, they stay until the camera has passed
    const all = [...map.islands, map.finale || { id: "finale", done: false }],
      theme = map.theme,
      free = core.H - (map.inset.top || 0) - (map.inset.bottom || 0),
      plan = (layout = mapLayout(
        core.W,
        core.H,
        free < 260 ? { top: core.H * 0.12, bottom: core.H * 0.12 } : map.inset,
        /* the controls leave no room while an on-screen keyboard is open */ !!map.finale,
        theme.layout === "arc",
      )),
      names = islandOrder(map.bay || 0, theme.landmark),
      bayX = scene.ox;
    rescue.reset();
    props.clear();
    scene.sway = [];
    drift = [];
    loose = [];
    core.glints = [];
    core.shallows = [];
    scene.isles = [];
    spots = {};
    dark();
    trail.reset();
    core.dim = 1;
    core.sun.r = plan.sun * core.P.sunScale;
    core.sun.dir.set(plan.sunX, core.sun.r * 0.45, -1).normalize();
    for (const o of old || []) props.put(o.name, { x: o.x, z: o.z, s: o.s, ry: o.ry });
    all.forEach((d, i) => {
      const fin = i === all.length - 1,
        [px, py, w] = plan.spots[fin ? 4 : i % 4],
        p = seat(px, py, w, plan),
        s = p.s,
        base = fin ? "island.finale" : names[i % 4],
        own = fin ? `isle.${(map.subject || "").split("-")[0]}-finale` : "isle." + d.id,
        name = props.has(own) ? own : base,
        gold = fin ? !!d.done : !!d.gold;
      const isl = {
        id: d.id,
        name,
        base,
        x: bayX + p.x,
        z: p.z,
        s,
        gold,
        fin,
        i,
        ry: fin ? 0 : -((px / core.W) * 2 - 1) * 0.35,
        px,
        py,
      };
      scene.isles.push(isl);
      spots[d.id] = isl;
      isl.prop = props.put(name, { x: isl.x, z: p.z, s: name === base ? s : s * fitOf(name), ry: isl.ry });
      props.live(isl.prop, 0);
      isl.tubes = tubesOf(name);
      isl.hue = gold ? NEON.gold : NEON.main;
      // The island brings its own ring of neon at the waterline: gold once mastered, turquoise before
      isl.ring = isl.tubes.find((t) => t.ring);
      if (isl.ring) core.setTubeColor(isl.ring, rgb(isl.hue));
      core.shallows.push((isl.shallow = { x: isl.x, z: p.z, r: 3.15 * s, p: 0.9 }));
      core.glints.push({
        x: isl.x,
        y: 1.1 * s,
        z: p.z + 2.6 * s,
        c: rgb(isl.hue),
        p: gold ? 0.75 : 0.42,
        size: 1.5 * s,
        isl,
      });
      if (gold) {
        const c = columns[i % 5];
        c.position.set(isl.x, -2.6 * s, p.z - 2.6 * s);
        c.scaling.set(11 * s, 10 * s, 1);
      }
    });
    scene.here = spots[map.current] || scene.isles[0];
    const add = (name, x, y, w, o = {}) => {
      const p = place(x * core.W, y * core.H),
        s = (w * 2 * Math.tan(plan.fov / 2) * core.aspect * p.depth) / 3,
        q = props.put(name, {
          x: bayX + p.x,
          z: p.z,
          s,
          ph: x * 19 + y * 11,
          at: [x * core.W, y * core.H, w * core.W],
          y0: o.y || 0,
          y: o.y || 0,
          ...o,
        });
      loose.push(q);
      return q;
    };
    // The emblem of the world stands behind the landmark
    const star = scene.isles.find((o) => o.base === MODEL[theme.landmark]),
      big = theme.emblem === "mast" || theme.emblem === "shapes";
    scene.star = star;
    if (star) {
      const side = star.px > core.W / 2 ? -1 : 1,
        s = star.s;
      loose.push(
        props.put(emblem[theme.emblem], {
          x: star.x + side * 3.5 * s,
          z: star.z - 4.2 * s,
          y: 0,
          y0: 0,
          s: s * (big ? 0.72 : 1.5),
          ry: 0,
        }),
      );
      core.glints.push({
        x: star.x + side * 3.5 * s,
        y: 5 * s,
        z: star.z - 4 * s,
        c: NEON.second,
        p: 0.6,
        size: 1.6 * s,
      });
    }
    // The car is parked in front of the hotel; Kroko keeps the standing area
    const hotel = scene.isles.find((o) => o.name === "island.b");
    if (hotel) {
      const c = Math.cos(hotel.ry),
        n = Math.sin(hotel.ry),
        s = hotel.s,
        car = props.put("car", {
          x: hotel.x + (1.42 * c + 1.17 * n) * s,
          y: 0.56 * s,
          z: hotel.z + (1.17 * c - 1.42 * n) * s,
          s: 0.5 * s,
          ry: hotel.ry + 0.84,
        });
      props.turn(car, 0.4);
      hotel.car = car;
    }
    const palm = (n, x, y, w, ry) => {
      scene.sway.push(add(n, x, y, w, { ry }));
      add("x.sand", x, y, w * 1.05);
    };
    const bird = (n, x, y, w, ry) => scene.sway.push(add(n, x, y, w, { ry, y: -0.2, bird: true }));
    // Boats cruise slowly across the bay and turn up again on the other side
    const boat = (x, y, w, dir) => {
      const o = add("boat", x, y, w, { ry: dir > 0 ? Math.PI / 2 : -Math.PI / 2 });
      o.speed = dir * 0.35 * o.s;
      o.reach = Math.tan(plan.fov / 2) * core.aspect * (plan.height - o.z) * 1.15;
      drift.push(o);
    };
    const bob = (n, x, y, w, ry) => drift.push(add(n, x, y, w, { ry }));
    const sky = (1 - plan.horizon) / 2,
      spot = (i) => [plan.spots[i][0] / core.W, plan.spots[i][1] / core.H],
      half = SIGN / core.H;
    if (plan.row) {
      boat(0.4, sky + 0.045, 0.035, 1);
      boat(0.7, sky + 0.1, 0.05, -1);
      palm("palm.b", 0.025, sky + 0.1, 0.06, 1);
      palm("palm.a", 0.975, sky + 0.09, 0.055, 2);
      const gap = (spot(0)[0] + spot(2)[0]) / 2,
        low = spot(0)[1];
      bird("flamingo.a", gap - 0.02, low + half * 0.7, 0.1, 0.6);
      bird("flamingo.b", gap + 0.035, low + half * 1.15, 0.1, -0.9);
      add("flamingo.neon", (spot(1)[0] + spot(3)[0]) / 2, spot(1)[1] - 0.035, 0.08, { ry: quarter });
      if (!map.finale) {
        bird("flamingo.a", 0.92, low + half * 0.4, 0.1, -0.7);
        bob("flamingo.float", 0.83, low + half * 0.9, 0.08, 0.5);
      }
    } else {
      boat(0.7, sky + 0.03, 0.08, -1);
      boat(0.3, sky + 0.012, 0.05, 1);
      const mid = (spot(0)[1] + spot(3)[1]) / 2;
      add("flamingo.neon", 0.5, spot(3)[1] + 0.02, 0.16, { ry: quarter });
      bird("flamingo.a", 0.47, spot(0)[1] - 0.005, 0.26, 0.5);
      bird("flamingo.b", 0.55, spot(0)[1] + 0.05, 0.26, -0.9);
      bob("flamingo.float", 0.5, mid + 0.05, 0.15, 0.6);
    }
    const wide = 2 * FAR * Math.tan(plan.fov / 2) * core.aspect,
      skylineScale = plan.row ? 4.6 : 3.6;
    town3 = core.skyline(-FAR, skylineScale, bayX, wide > 560 ? 5 : 3);
    for (const o of town3) o.dx = o.x - bayX;
    hoop.o = props.put("x.hoop", { x: bayX, z: -10, s: 0.001 });
    drive.o = null;
    scene.coast = { z: -FAR + 12, s: skylineScale * 0.95, half: Math.max(wide / 2, 120) };
    drive.wait = Math.max(drive.wait, 3);
    core.traffic(0, scene.coast.z, scene.coast.s, scene.coast.half, true, bayX);
    beams.forEach((b, i) => {
      b.dx = wide * (-0.36 + i * 0.24);
      b.position.set(bayX + b.dx, 2, -FAR - 14);
      b.scaling.set(16, plan.row ? 130 : 105, 1);
    });
    rider.start(scene.here, mode === "play", { snap: true, face: yawTo(scene.here) });
    // Sharks circle where neither islands, signs, Kroko nor flamingos are
    const taken = scene.isles
      .flatMap((o) => {
        const w = plan.spots[o.fin ? 4 : o.i % 4][2];
        return [
          [o.px - w * 0.52, o.py - w * 0.9, o.px + w * 0.52, o.py + (o === scene.here ? 0.2 * w : 6)],
          [o.px - 70, o.py, o.px + 70, o.py + SIGN + 6],
        ];
      })
      .concat(loose.filter((o) => o.at).map(({ at: [x, y, w] }) => [x - w * 0.35, y - w * 0.9, x + w * 0.35, y + 8]));
    sharks.build({
      place,
      tan: Math.tan(plan.fov / 2),
      ox: bayX,
      top: ((1 - plan.horizon) / 2) * core.H + 16,
      bottom: core.H - Math.max(map.inset.bottom || 0, 12),
      rects: taken,
    });
  }

  function stand(isl) {
    // on land, only outside a level: Kroko at the front of an island
    rider.reset();
    trail.reset();
    const left = isl.name === "island.b" ? -0.35 : 0,
      s = isl.s;
    Object.assign(kroko, {
      s: s * 1.55,
      x: isl.x + (Math.sin(isl.ry) * 1.6 + left) * s,
      y: 0.5 * s,
      z: isl.z + Math.cos(isl.ry) * 1.6 * s,
      yaw: clamp(-(isl.x - scene.ox) * 0.02, -0.4, 0.4),
      roll: 0,
      pitch: 0,
    });
    kroko.board(false);
    core.boat.wake = 0;
    core.accent.light.position.set(kroko.x + s, 3 * s, kroko.z + 3 * s);
  }

  // Everything between the camera and Kroko dives under water while he is in focus
  function dive() {
    for (const o of scene.isles)
      if (o !== scene.here && o.z > scene.here.z + 0.6 * scene.here.s) {
        o.prop.y = -9 * o.s * sink;
        props.set(o.prop);
        o.shallow.p = 0.9 * (1 - sink);
        columns[o.i % 5].fx.hide = sink > 0.05;
        if (o.car) {
          o.car.y = 0.56 * o.s - 9 * o.s * sink;
          props.set(o.car);
          props.turn(o.car, 0.4);
        }
        const g = core.glints.find((g) => g.isl === o);
        if (g) ((g.live = sink > 0.05), (g.p = sink > 0.05 ? 0 : o.gold ? 0.75 : 0.42));
      }
    for (const o of loose)
      if (o.z > kroko.z - 0.4 * kroko.s) {
        o.dive = -7 * o.s * sink;
        props.set(Object.assign(o, { y: o.y0 + o.dive }));
      }
  }

  // camera
  const mapPose = () => {
    const L = layout,
      p = Math.atan(L.horizon * Math.tan(L.fov / 2));
    return {
      eye: vec(scene.ox, L.height, 0),
      at: vec(scene.ox, L.height - Math.sin(p) * 50, -Math.cos(p) * 50),
      fov: L.fov,
      sx: 0,
      sy: 0,
      roll: 0,
    };
  };
  // What Kroko covers, in body units around his feet, measured on the model with some air: snout, hands, tail and
  // both ends of the board
  const BOX = {
      surf: { x0: -1.05, x1: 1.24, y0: -0.24, y1: 1.76 },
      land: { x0: -0.85, x1: 0.95, y0: -0.05, y1: 2.2 },
      face: { x0: -0.5, x1: 0.95, y0: 0.92, y1: 1.74 },
    },
    SPIN = 1.38;
  // Kroko fills the given rectangle with his whole outline. During a stunt (zoom) the jump has to fit as well. Only a
  // very low one shows just his face.
  function focusPose(k = kroko, { az = 0, box = BOX.surf, eye = 0.95, rect } = {}) {
    const W = core.W,
      H = core.H,
      g = rect || (figureOf && figureOf()),
      r = g && g.height > 8 && g.width > 8 ? g : { x: W * 0.3, y: H * 0.08, width: W * 0.4, height: H * 0.28 },
      b = r.height < 96 ? BOX.face : box;
    const still = Math.min(r.height / (b.y1 - b.y0), r.width / (b.x1 - b.x0)),
      high = Math.min(
        still,
        (r.y + r.height - 4) / ((k.jump || 0) + 2.1),
        Math.min(r.width / 2 + 14, r.x + r.width / 2) / SPIN,
      ),
      z = k.zoom || 0,
      px = mix(still, high, z);
    const fov = 0.8,
      t = 2 * Math.tan(fov / 2),
      D = k.s * (H / (t * px) + 0.75),
      cx = mix((b.x0 + b.x1) / 2, 0, z),
      cy = mix((b.y0 + b.y1) / 2, r.height / px / 2 - 0.3, z),
      at = vec(k.x + cx * k.s, k.y + cy * k.s, k.z),
      up = eye * k.s,
      flat = Math.sqrt(Math.max(1, D * D - up * up));
    return {
      eye: vec(at.x + Math.sin(az) * flat, at.y + up, at.z + Math.cos(az) * flat),
      at,
      fov,
      sx: ((r.x + r.width / 2) / W) * 2 - 1,
      sy: 1 - ((r.y + r.height / 2) / H) * 2,
      roll: 0,
    };
  }
  const mapStyle = () => core.setLook(lookOf(map.theme), mode === "hidden" ? 0 : 0.7);
  const now = () => ({
    eye: rig.eye.clone(),
    at: rig.at.clone(),
    fov: rig.fov,
    sx: rig.shiftX,
    sy: rig.shiftY,
    roll: rig.roll,
  });
  const apply = (p) => {
    rig.eye.copyFrom(p.eye);
    rig.at.copyFrom(p.at);
    rig.fov = p.fov;
    rig.shiftX = p.sx || 0;
    rig.shiftY = p.sy || 0;
    rig.roll = p.roll || 0;
  };
  /**
   * Moves to a pose that is computed anew in every frame. style: "glide", "follow" (swings along with Kroko) or "sky"
   * (over the sky).
   */
  function fly(goal, dur, { style = "glide", done } = {}) {
    camGoal = goal;
    if (cam) {
      const c = cam;
      cam = null;
      c.done && c.done();
    }
    if (!dur || calm) {
      cam = null;
      apply(goal());
      done && done();
      return;
    }
    cam = { from: now(), t: 0, dur, style, done, side: Math.sign((spots[scene.here?.id]?.x ?? 0) - rig.eye.x) || 1 };
  }
  /**
   * The first ride: the camera stays with Kroko, pulls back and rises until the bay fills the picture. from: his free
   * rectangle at the start.
   * The picture is shifted so that his whole outline stays inside from the first to the last frame.
   */
  function voyage(from, dur, done) {
    const mid = () => {
      const w = core.W,
        h = core.H,
        size = Math.min(h * 0.4, w * 0.62);
      return { x: w / 2 - size / 2, y: h * 0.52 - size * 0.4, width: size, height: size };
    };
    fly(mapPose, dur, { done });
    if (cam)
      cam.path = (u) => {
        const a = ease(u / 0.42),
          b = ease((u - 0.42) / 0.58),
          m = mid(),
          rect = Object.fromEntries(["x", "y", "width", "height"].map((k) => [k, mix(from[k], m[k], a)]));
        const near = focusPose({ x: kroko.x, y: 0.12, z: kroko.z, s: kroko.s }, { eye: mix(0.7, 2.6, a), rect }),
          far = mapPose();
        // Never closer than the way between both distances, or the camera would overtake him
        const k = vec(kroko.x, 0.8 * kroko.s, kroko.z),
          eye = mixV(near.eye, far.eye, b),
          way = eye.subtract(k),
          least = mix(Vector3.Distance(near.eye, k), Vector3.Distance(far.eye, k), b);
        if (way.length() < least) eye.copyFrom(k.add(way.scale(least / way.length())));
        return {
          eye,
          at: mixV(near.at, far.at, b),
          fov: mix(near.fov, far.fov, b),
          sx: mix(near.sx, far.sx, b),
          sy: mix(near.sy, far.sy, b),
          roll: Math.sin(Math.PI * 2 * u) * -0.03 * Math.sin(Math.PI * u),
        };
      };
  }
  /** Shifts the picture as far as needed to keep the whole surfer inside, with a margin. */
  function keepInside() {
    core.aim();
    let l = 1e9,
      r = -1e9,
      t = 1e9,
      d = -1e9;
    const s = kroko.s,
      W = core.W,
      H = core.H,
      air = Math.min(W, H) * 0.02;
    for (const [x, z] of [
      [-1.3, 0],
      [1.3, 0],
      [0, -1.3],
      [0, 1.3],
    ])
      for (const y of [-0.3, 1.95]) {
        const q = core.project(kroko.x + x * s, kroko.y + y * s, kroko.z + z * s);
        l = Math.min(l, q.x);
        r = Math.max(r, q.x);
        t = Math.min(t, q.y);
        d = Math.max(d, q.y);
      }
    const dx = l < air ? air - l : r > W - air ? W - air - r : 0,
      dy = t < air ? air - t : d > H - air ? H - air - d : 0;
    if (dx || dy) {
      rig.shiftX += (dx / W) * 2;
      rig.shiftY -= (dy / H) * 2;
    }
  }
  const mixV = (a, b, t) => vec(mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t));
  function moveCamera(dt) {
    if (!camGoal) return;
    const g = camGoal();
    if (cam) {
      const c = cam,
        u = clamp((c.t += dt) / c.dur),
        f = c.from,
        e = c.style === "in" ? u * u : c.style === "out" ? 1 - (1 - u) ** 2.2 : u * u * u * (u * (u * 6 - 15) + 10),
        p = {
          eye: mixV(f.eye, g.eye, e),
          at: mixV(f.at, g.at, e),
          fov: mix(f.fov, g.fov, e),
          sx: mix(f.sx, g.sx, e),
          sy: mix(f.sy, g.sy, e),
          roll: mix(f.roll, g.roll, e),
        };
      const hump = Math.sin(Math.PI * e);
      if (c.style === "follow") {
        // looks after the surfer, dips towards the water, leans into the turn
        const k = vec(kroko.x, kroko.y + kroko.s, kroko.z),
          look = ease(u / 0.3) * (1 - ease((u - 0.55) / 0.45));
        p.at = mixV(p.at, k, look * 0.75);
        p.eye.y -= hump * Math.min(3.2, p.eye.y * 0.32);
        p.eye.x += hump * c.side * 2.2;
        p.roll += Math.sin(Math.PI * 2 * Math.min(1, u * 1.05)) * -0.085 * c.side;
        p.fov += hump * 0.12;
      } else if (c.style === "pan") {
        p.roll += Math.sin(Math.PI * 2 * e) * -0.05 * c.side;
        p.eye.y -= hump * 2.4;
        p.at.y -= hump * 2;
      } else if (c.style === "sky") {
        const up = Math.sin(Math.PI * u) ** 0.8;
        p.at.y += up * 95;
      }
      apply(c.path ? c.path(u) : p);
      if (c.path || (trip && !pan)) keepInside();
      if (c.at && u >= c.at.u) {
        const f2 = c.at.run;
        c.at = null;
        f2();
      }
      if (u >= 1 && cam === c) {
        cam = null;
        c.done && c.done();
      }
    } else {
      // gentle catch-up when the free rectangle changes
      const f = calm ? 1 : 1 - Math.exp(-dt * 9),
        c = now();
      apply({
        eye: mixV(c.eye, g.eye, f),
        at: mixV(c.at, g.at, f),
        fov: mix(c.fov, g.fov, f),
        sx: mix(c.sx, g.sx, f),
        sy: mix(c.sy, g.sy, f),
        roll: mix(c.roll, g.roll || 0, f),
      });
      if (Math.abs(c.sy - g.sy) > 0.004 || Math.abs(c.sx - g.sx) > 0.004) restless = Math.max(restless, 0.2);
    }
  }
  // Breathing and a little parallax from the pointer; applied after everything else and never stored
  function sway3d(dt) {
    if (calm) return null;
    const f = 1 - Math.exp(-dt * 3);
    pointer.sx += (pointer.x - pointer.sx) * f;
    pointer.sy += (pointer.y - pointer.sy) * f;
    const k = mode === "surf" ? 0 : mode === "party" ? 0.35 : mode === "play" ? 0.25 : 1,
      D = Vector3.Distance(rig.eye, rig.at) * 0.012 * k,
      x = (pointer.sx * 1.6 + Math.sin(core.time * 0.31) * 0.5) * D,
      y = (-pointer.sy * 0.7 + Math.sin(core.time * 0.43 + 1) * 0.35) * D,
      keep = rig.eye.clone();
    rig.eye.x += core.right.x * x;
    rig.eye.z += core.right.z * x;
    rig.eye.y = Math.max(0.35, rig.eye.y + y);
    return keep;
  }

  // what the app is told
  function anchors(visible) {
    if (!map || !map.onAnchors) return;
    const keep = now();
    apply(mapPose());
    core.aim();
    const list = scene.isles
      .filter((s) => !s.fin || map.finale)
      .map((s) => {
        const p = core.project(s.x, 0, s.z + 3.3 * s.s),
          c = core.project(s.x, 0, s.z),
          b = core.project(s.x + 3 * s.s, 0, s.z);
        return {
          id: s.id,
          x: Math.round(c.x * 10) / 10,
          y: Math.round(p.y * 10) / 10,
          visible: visible && p.front,
          width: Math.round((b.x - c.x) * 2),
        };
      });
    apply(keep);
    const k = JSON.stringify(list);
    if (k !== lastAnchors) {
      lastAnchors = k;
      map.onAnchors(list);
    }
  }
  function tellHead() {
    if (!onHead || rider.act) return;
    const top = core.project(kroko.x, kroko.y + 2.12 * kroko.s, kroko.z),
      foot = core.project(kroko.x, kroko.y, kroko.z),
      h = {
        x: Math.round(top.x),
        y: Math.round(top.y),
        height: Math.round(foot.y - top.y),
        still: !cam && !trip && !pan && mode !== "surf",
      },
      k = `${h.x},${h.y},${h.still}`;
    // Placing the speech bubble costs a layout, and it is hidden while he moves
    if (core.q.cheap && !h.still && lastHead.endsWith("false") && core.time - headAt < 0.2) return;
    if (k !== lastHead) {
      lastHead = k;
      headAt = core.time;
      onHead(h);
    }
  }

  function tellWorlds() {
    if (!onWorlds) return;
    const list = worlds.marks(),
      k = JSON.stringify(list);
    if (k !== lastMarks) {
      lastMarks = k;
      onWorlds(list);
    }
  }

  // mode changes
  const release = () => {
    const list = pending;
    pending = [];
    list.forEach((f) => f());
  };
  function enter(m) {
    if (cam) {
      const c = cam;
      cam = null;
      c.done && c.done();
    }
    if (trip) {
      const t = trip;
      trip = null;
      t.done && t.done();
    }
    release();
    if (mode === "worlds" && m !== "worlds") {
      worlds.stop();
      onWorlds = null;
      core.grid = 0;
    }
    core.shallows = m === "map" || m === "play" ? core.shallows : [];
    if (surf) {
      surf.close();
      surf = null;
      rig.shake = 0;
      core.bars = core.grid = 0;
    }
    if (party.state) {
      party.stop();
      core.resetLights();
    }
    gestures.enter("");
    rider.stop();
    pan = null;
    intro = null;
    hold = 0;
    kroko.speed = calm ? 0.6 : 1;
    core.scroll = 0;
    core.accent.power = 0;
    core.boat.wake = 0;
    core.dim = 1;
    lightTown(1);
    mode = m;
    restless = 2.5;
    canvas.style.visibility = m === "hidden" ? "hidden" : "";
    wake();
  }

  /** Kroko rides his board to an island. */
  function ride(isl, dur, done) {
    const close = mode === "play",
      a = { x: kroko.x, z: kroko.z, s: kroko.s },
      yaw = kroko.yaw + kroko.side,
      b = rider.home(isl, close, yawTo(isl));
    scene.here = isl;
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (calm || d < 4.5 * isl.s) {
      rider.start(isl, close, { face: yawTo(isl) });
      done && done();
      return false;
    }
    rider.stop();
    kroko.board(true);
    kroko.play("surf", { fade: 0.15 });
    trail.reset();
    const side = b.x > a.x ? 1 : -1,
      near = Math.max(a.z, b.z);
    trip = {
      isl,
      from: a,
      to: b,
      mid: { x: (a.x + b.x) / 2 + side * d * 0.12, z: mix((a.z + b.z) / 2, near, 0.75) + 1.2 * a.s },
      t: 0,
      dur: dur || clamp(0.95 + d / 160, 1, 1.5),
      yaw,
      done,
    };
    return true;
  }
  function tickRide(dt) {
    const way = trip;
    way.t += dt;
    const u = clamp(way.t / way.dur),
      e = ease(u),
      a = way.from,
      b = way.to,
      q = 1 - e;
    let x = q * q * a.x + 2 * q * e * way.mid.x + e * e * b.x;
    const z = q * q * a.z + 2 * q * e * way.mid.z + e * e * b.z;
    if (pan) x = rig.eye.x + mix(a.x - pan.from, b.x - scene.ox, e); // stays in the picture while the camera pans
    const dx = x - kroko.x,
      dz = z - kroko.z;
    kroko.s = mix(a.s, b.s, e);
    kroko.x = x;
    kroko.z = z;
    kroko.y = kroko.s * (0.04 + Math.sin(core.time * 7) * 0.02);
    // One jump on the first ride: a wave lifts him in the middle of the way
    const air = way.hop ? clamp((u - way.hop) / 0.2) : 0,
      flying = air > 0 && air < 1;
    if (flying) kroko.y += Math.sin(Math.PI * air) * 0.75 * kroko.s;
    if (way.hop && air >= 1) {
      way.hop = 0;
      core.wave(x, z, NEON.cyan, 0.5, 4 * kroko.s, 1.2);
      core.burst(20, () => [
        x,
        0.15,
        z,
        rand(-3, 3) * kroko.s,
        rand(1.5, 4) * kroko.s,
        rand(-2, 2) * kroko.s,
        [0.6, 0.93, 1],
        0.7,
        0.1 * kroko.s,
        7 * kroko.s,
      ]);
    }
    if (Math.hypot(dx, dz) > 1e-4) {
      const want = Math.atan2(dx, dz);
      let d = want - way.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      way.yaw += d * Math.min(1, dt * (way.soft || 10));
      kroko.pitch = clamp(-d * 0.8, -0.35, 0.35) * (way.soft ? 0.4 : 1);
      core.boat.dx = Math.sin(way.yaw);
      core.boat.dz = Math.cos(way.yaw);
    }
    kroko.yaw = way.yaw - kroko.side;
    kroko.roll = flying ? Math.cos(Math.PI * air) * 0.22 : 0;
    core.boat.x = x;
    core.boat.z = z;
    core.boat.wake = flying ? 0.2 : 0.9;
    if (!flying) trail.point(x, 0.12 * kroko.s, z, 0.8, 0.28 * kroko.s);
    if (!flying)
      core.burst(3, () => [
        x,
        0.1,
        z,
        rand(-1.8, 1.8) * kroko.s,
        rand(1, 3) * kroko.s,
        rand(-1.8, 1.8) * kroko.s,
        [0.3, 0.62, 0.8],
        0.6,
        0.07 * kroko.s,
        5 * kroko.s,
      ]);
    if (u >= 1) finishRide();
  }
  function finishRide() {
    const T = trip;
    trip = null;
    scene.here = T.isl;
    rider.start(T.isl, mode === "play", { face: yawTo(T.isl) });
    land();
    T.done && T.done();
  }
  const land = () => {
    const h = scene.here;
    scene.beat = Math.max(scene.beat, 0.6);
    core.wave(h.x, h.z, h.gold ? NEON.gold : NEON.turquoise, 0.6, 5 * h.s, 1.3);
    if (calm) return;
    core.wave(kroko.x, kroko.z + 2 * h.s, NEON.cyan, 0.4, 3.4 * h.s, 1.5);
    core.burst(22, () => {
      const a = rand(0, 6.28);
      return [
        kroko.x,
        0.2 * h.s,
        h.z + 2.9 * h.s,
        Math.cos(a) * 2.4 * h.s,
        rand(1.5, 4) * h.s,
        Math.abs(Math.sin(a)) * 1.8 * h.s,
        [0.6, 0.93, 1],
        rand(0.5, 0.9),
        0.09 * h.s,
        7 * h.s,
      ];
    });
  };

  // per-frame updates
  function tickScene(dt) {
    const t = core.time,
      motion = calm ? 0 : 1,
      here = scene.here;
    for (const o of scene.isles) if (o.prop.b.kids.length && (motion || o.prop.y)) props.live(o.prop, motion * t);
    for (const o of scene.sway) {
      const f = o.fast ? 3 : o.bird ? 0.7 : 0.8;
      o.rz = Math.sin(t * f + o.ph) * (o.fast ? 0.08 : o.bird ? 0.05 : 0.035) * motion;
      o.rx = Math.sin(t * 0.55 + o.ph * 2) * (o.bird ? 0.06 : 0.02) * motion;
      if (o.fast) o.y = -0.15 * here.s + Math.abs(Math.sin(t * 3 + o.ph)) * 0.12 * here.s * motion;
      props.set(o);
    }
    for (const o of drift) {
      if (o.speed && motion) {
        o.x += o.speed * dt;
        if (Math.abs(o.x - scene.ox) > o.reach && Math.sign(o.x - scene.ox) === Math.sign(o.speed))
          o.x = scene.ox - Math.sign(o.speed) * o.reach;
        if (Math.random() < dt * 5)
          core.spark(
            o.x - Math.sign(o.speed) * 1.6 * o.s,
            0.05,
            o.z,
            -o.speed * 0.4,
            0.35 * o.s,
            0,
            [0.6, 0.9, 1],
            0.9,
            0.16 * o.s,
            0.5 * o.s,
          );
      }
      o.y = (o.dive || 0) + Math.sin(t * 1.1 + o.ph) * 0.05 * o.s * motion;
      o.rz = Math.sin(t * 0.9 + o.ph) * 0.05 * motion;
      props.set(o);
    }
    // The island answers in the same beat as the board and grows brighter with the streak
    scene.beat = Math.max(0, scene.beat - dt * 1.5);
    const beat = ease(scene.beat);
    glowNow = mix(glowNow, level, 1 - Math.exp(-dt * 3));
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2) * motion,
      play = mode === "play";
    for (const s of scene.isles)
      for (const u of s.tubes)
        u.gain =
          (u === flick?.t ? flick.k : 1) *
          (s === here
            ? (u.ring ? 0.85 + (play ? 0 : 0.35) * pulse : 0.88) + glowNow * 0.11 + beat * 0.35
            : s.gold && u.ring
              ? 0.75 + 0.3 * (0.5 + 0.5 * Math.sin(t * 1.5 + s.i) * motion)
              : u.ring
                ? 0.62
                : 0.85);
    // Now and then one tube somewhere falters for a moment
    if (motion) {
      flickAt -= dt;
      if (flickAt < 0 && !flick) {
        const s = scene.isles[Math.floor(Math.random() * scene.isles.length)],
          l = s.tubes;
        flick = l.length && s !== here ? { t: l[Math.floor(Math.random() * l.length)], u: 0, k: 1 } : null;
        flickAt = rand(12, 26);
      }
      if (flick) {
        flick.u += dt;
        flick.k = flick.u < 0.12 ? 0.3 : flick.u < 0.42 ? 1 : flick.u < 0.5 ? 0.45 : 1;
        if (flick.u > 0.7) flick = null;
      }
    }
    const show = party.state && !party.state.hold ? 1 : 0;
    core.bars = mix(core.bars, show, 1 - Math.exp(-dt * 2.5));
    core.grid = mix(core.grid, show * 0.7, 1 - Math.exp(-dt * 2.5));
    const gold = here.gold || (play && level > 1),
      hue = rgb(gold ? NEON.gold : NEON.main);
    pool.position.set(here.x, 0.03, here.z);
    pool.scaling.setAll(here.s * (4.9 + 0.12 * pulse + beat * 0.6));
    pool.fx.c = hue;
    pool.fx.a =
      party.state || intro ? 0 : ((mode === "map" ? 0.5 + 0.22 * pulse : 0.2 + glowNow * 0.1) + beat * 0.5) * core.boot;
    crown.position.set(here.x, -4 * here.s, here.z - 2.8 * here.s);
    crown.scaling.set((11 + glowNow * 1.5) * here.s, (12 + glowNow * 1.5) * here.s, 1);
    crown.fx.c = hue;
    crown.fx.a = play ? glowNow * 0.1 + beat * 0.16 * (level ? 1 : 0.4) : 0;
    if (play && level && motion && Math.random() < dt * level * 3)
      core.spark(
        here.x + rand(-2.8, 2.8) * here.s,
        0.5 * here.s,
        here.z + rand(-2.5, 0.5) * here.s,
        0,
        rand(0.6, 1.2) * here.s,
        0,
        hue,
        2,
        0.08 * here.s,
      );
    const cx = pan ? rig.eye.x : scene.ox;
    if (pan) {
      for (const o of town3) {
        o.x = cx + o.dx;
        props.set(o);
      }
      drive.road.x = cx;
      props.set(drive.road);
    }
    beams.forEach((b, i) => {
      b.position.x = cx + b.dx;
      b.rotation.z = Math.sin(t * (0.16 + i * 0.03) * motion + i * 1.9) * 0.5;
      b.fx.a = i % 3 ? 0 : 0.07 * core.boot;
    });
    if (!(party.state && party.state.big)) core.traffic(dt, scene.coast.z, scene.coast.s, scene.coast.half, false, cx);
    for (const s of scene.isles)
      if (s.gold) {
        const c = columns[s.i % 5];
        c.fx.a =
          c.fx.hide || party.state
            ? 0
            : (0.26 + 0.08 * Math.sin(t * 1.5 + s.i) * motion) * core.boot * (play && s === here ? 0.5 : 1);
        if (motion && Math.random() < dt * 2.2)
          core.spark(
            s.x + rand(-2.4, 2.4) * s.s,
            0.6 * s.s,
            s.z + rand(-2, 2) * s.s,
            0,
            0.9 * s.s,
            0,
            rgb(NEON.gold),
            2.2,
            0.1 * s.s,
          );
      }
    under.position.set(kroko.x, kroko.y + 0.04, kroko.z);
    under.scaling.setAll(1.25 * kroko.s);
    under.fx.a = trip || party.state || intro ? 0 : 0.35 * core.boot;
    core.accent.color = hue;
    core.accent.power = intro ? 0.3 : 0.32 + glowNow * 0.13 + beat * 0.5;
    if (Math.abs(sink - sinkGoal) > 0.001) {
      sink = calm ? sinkGoal : clamp(sink + Math.sign(sinkGoal - sink) * dt * 1.7);
      dive();
      restless = Math.max(restless, 0.3);
    }
    if (trip) tickRide(dt);
    else if (!intro && !rider.on) trail.fade(dt);
    if (!trip && !intro) rider.tick(dt, restless > 0);
    sharks.tick(dt, {
      sink,
      still: !cam && !trip && !pan,
      show: !party.state && !intro,
      scene: () => ({ here: here, isles: scene.isles, board: boardOf && boardOf(), figure: figureOf && figureOf() }),
    });
  }

  // Opening: low over the water towards the sun, the town lights up, Kroko surfs into the picture and straightens his
  // shades
  function tickIntro(dt) {
    const I = intro,
      u = (I.t += dt);
    lightTown(ease((u - 0.3) / 2.3));
    if (!I.landed) {
      const k = ease(clamp((u - 0.7) / 1.9)),
        g = I.spot,
        side = (1 - k) * -17,
        x = g.x + side + Math.sin(k * 6) * 0.5 * (1 - k),
        z = g.z - (1 - k) * 12;
      kroko.yaw = 0.35;
      kroko.pitch = (1 - k) * 0.2;
      kroko.x = x;
      kroko.z = z;
      kroko.y = g.y + Math.sin(core.time * 1.7) * 0.05;
      Object.assign(core.boat, { x, z, dx: 0.8, dz: 0.6, wake: 0.9 * (1 - k) });
      if (k < 0.97) {
        trail.point(x, 0.1, z, 0.8 * (1 - k * 0.6), 0.3);
        core.burst(2, () => [x, 0.1, z, rand(-2.5, 0.5), rand(1, 2.8), rand(-1.4, 1.4), [0.55, 0.9, 1], 0.6, 0.16, 5]);
      } else trail.fade(dt);
      if (u > 2.7) {
        I.landed = true;
        kroko.over("cheer3");
        core.wave(g.x, g.z, NEON.turquoise, 0.5, 6, 1.6);
      }
    } else {
      trail.fade(dt);
      kroko.pitch = 0;
      core.boat.wake = 0;
      kroko.y = I.spot.y + Math.sin(core.time * 1.1) * 0.06;
      kroko.roll = Math.sin(core.time * 0.9) * 0.03;
    }
  }

  // loop
  function tick(at) {
    raf = 0;
    if (!alive || mode === "hidden" || document.hidden || lost) return;
    raf = requestAnimationFrame(tick);
    const gap = (at - last) / 1000;
    if (gap < 1 / 100) return; /* 120 Hz screens render every other frame */
    // While the player reads or types nothing big moves: half the frames are enough and save the battery
    if (board.moved()) restless = Math.max(restless, 0.35);
    const lazy = mode === "play" && restless <= 0 && !cam && !trip && !intro && !rider.act,
      typing = core.q.cheap && at - keyAt < 700 && !rider.act;
    if (gap < core.pace(lazy, typing) || (typing && at - keyAt < KEY_PAUSE && gap < 0.25)) return;
    last = at;
    restless -= gap;
    if (gap > 0.5 || lazy || typing) core.skipFpsWindow();
    else core.watchFps(gap);
    const flying = cam || trip || intro || (party.state && !party.state.hold),
      riding = rider.act || mode === "surf";
    if (flying || riding) {
      rushUntil = at + 350;
      rush = flying ? "fly" : "ride";
    }
    core.hurry(at < rushUntil ? rush : "");
    step(Math.min(gap, 0.07), Math.min(gap, 1));
  }
  function step(dt, real = dt) {
    clock += real;
    const greet = gestures.tick(
      clock,
      rider.on && !rider.act && !cam && !trip && !pan && !intro && !party.state && !kroko.busy,
    );
    if (greet) gesture(greet);
    if (kroko.gesturing && (!rider.on || party.state)) kroko.over(null); // he sets off or steps ashore
    if (mode === "surf") surf.update(dt, real);
    else if (mode === "worlds") {
      worlds.tick(dt);
      moveCamera(dt);
      if (!cam) core.aim();
    } else {
      if (fresh && !cam && !trip && !pan && !intro && !rider.act && !party.state) {
        fresh = false;
        restless = 1;
        const at = { x: kroko.x, y: kroko.y, z: kroko.z, yaw: kroko.yaw };
        rebuild();
        if (rider.on) {
          Object.assign(kroko, at);
          rider.start(scene.here, mode === "play", { face: yawTo(scene.here) });
        }
      }
      tickScene(dt);
      if (intro) tickIntro(dt);
      if (party.state) {
        const P = party.state,
          r = party.tick(dt),
          c = party.camera(P.t),
          cut = P.shot !== c.shot && P.shot >= 0 && !P.hold;
        if (P.shot !== c.shot) {
          P.shot = c.shot;
          if (cut) {
            cam = null;
            apply(shifted(c));
          }
        }
        camGoal = () => shifted(party.camera(party.state ? party.state.t : 0));
        if (!cam && !P.hold) apply(shifted(c));
        under.fx.a = pool.fx.a = 0;
        if (!P.hold && r.u >= (calm ? 2.6 : LENGTH[P.kind]) && !P.over) {
          P.over = true;
          release();
        }
      }
      moveCamera(dt);
    }
    rescue.tick(surf?.paused ? 0 : dt);
    const keep = sway3d(dt);
    kroko.update(dt);
    board.update(dt, ease(scene.beat), pointer);
    core.render(dt);
    if (mode === "worlds") tellWorlds();
    else tellHead();
    const at = kroko.riding ? "surf" : "land";
    if (canvas.dataset.kroko !== at) canvas.dataset.kroko = at;
    if (keep) rig.eye.copyFrom(keep);
  }
  // Celebrations are centred in the space the app leaves free
  const shifted = (c) => {
    const r = figureOf && figureOf(),
      k = r && r.height > 60 ? r : { x: 0, y: 0, width: core.W, height: core.H },
      sy = 1 - ((k.y + k.height / 2) / core.H) * 2,
      sx = ((k.x + k.width / 2) / core.W) * 2 - 1,
      far = Math.max(1, (0.72 * core.H) / k.height),
      eye = c.eye.subtract(c.at).scale(far).add(c.at);
    eye.y = Math.max(0.5, eye.y);
    return { ...c, eye, sx, sy, roll: c.roll || 0 };
  };
  function gesture(name) {
    const s = kroko.gesture(name);
    if (s) {
      gestures.busy(s);
      restless = Math.max(restless, s);
    }
  }
  const typed = (e) => {
      if (e.type === "keydown" && (e.metaKey || e.ctrlKey || e.altKey)) return;
      gestures.input();
      if (kroko.gesturing) kroko.over(null);
    },
    tapped = () => gestures.touch();
  function wake() {
    if (!raf && alive && mode !== "hidden" && !document.hidden && !lost) {
      last = performance.now();
      core.skipFpsWindow();
      raf = requestAnimationFrame(tick);
    }
  }
  const onVis = () => {
      if (!document.hidden) wake();
    },
    onPoint = (e) => {
      if (e.pointerType !== "mouse") return;
      pointer.x = (e.clientX / innerWidth) * 2 - 1;
      pointer.y = (e.clientY / innerHeight) * 2 - 1;
    };
  const onKey = (e) => {
    if (e.target.matches?.("input, textarea")) keyAt = performance.now();
  };
  const onSize = () => {
    if (!alive || !canvas.clientWidth) return;
    const w = core.W,
      h = core.H;
    core.resize();
    if (Math.abs(core.W - w) < 1 && Math.abs(core.H - h) < 1) return;
    restless = 1;
    // A flight or a jump that began in the old window is over: everything goes to its new place at once
    if (cam && !(party.state && !party.state.hold)) {
      const c = cam;
      if (c.at) {
        c.at.run();
        c.at = null;
      }
      cam = null;
      c.done && c.done();
    }
    if (mode === "worlds") {
      if (!cam) apply(worlds.pose(worldInset));
      tellWorlds();
    }
    rebuild();
  };
  const rebuild = () => {
    if (mode === "map" || mode === "play") {
      if (trip) finishRide();
      pan = null;
      map.current = scene.here.id;
      const s = sink;
      buildMap();
      sink = s;
      dive();
      if (intro) {
        intro.spot = floatSpot();
        Object.assign(kroko, intro.spot);
        kroko.board(true);
        rider.stop();
        kroko.play("surf");
      } else if (mode === "play" && onLand) {
        stand(scene.here);
        kroko.play("idle");
        turn();
      }
      if (camGoal && !cam) apply(camGoal());
      if (mode === "map" && !intro) anchors(!cam);
    }
  };
  document.addEventListener("visibilitychange", onVis);
  addEventListener("pointermove", onPoint, { passive: true });
  addEventListener("keydown", typed, true);
  addEventListener("keydown", onKey, true);
  addEventListener("input", typed, true);
  addEventListener("pointerdown", tapped, true);
  const watch = new ResizeObserver(onSize);
  watch.observe(canvas);
  core.engine.onContextLostObservable.add(() => {
    lost = true;
  });
  core.engine.onContextRestoredObservable.add(() => {
    lost = false;
    core.setQuality(core.level);
    wake();
  });
  core.ready();
  canvas.style.visibility = "hidden";

  // Three-quarter view, turned towards the board
  const yawTo = (isl) => (faceOf() === "down" ? -0.45 : -0.38) + isl.ry * 0.5;
  function turn() {
    kroko.yaw = ({ right: 0.62, left: -0.62 }[faceOf()] ?? 0.38) + scene.here.ry * 0.5;
  }
  const floatSpot = () => ({ x: scene.ox + 2, y: 0.12, z: 34, s: 1.7, yaw: 0.3, roll: 0, pitch: 0 });
  const isMap = () => mode === "map" || mode === "play" || mode === "party";
  const defaults = () => {
    if (!map)
      map = {
        subject: "",
        bay: 0,
        islands: ["a", "b", "c", "d"].map((id) => ({ id })),
        current: "a",
        finale: null,
        inset: {},
        theme: themeOf({}),
      };
  };

  // public API
  const api = {
    /**
     * The bay from above. Resolves when the camera has arrived. Another bay of the same subject lies to the side,
     * another subject behind the sky.
     */
    showMap(o) {
      const before = map,
        from = mode,
        wasIntro = !!intro,
        sunk = sink;
      restless = 2;
      onLand = false;
      const inParty = !!party.state;
      map = {
        ...o,
        islands: o.islands || [],
        finale: o.finale || null,
        bay: o.bay || 0,
        inset: o.inset || {},
        theme: o.theme || themeOf({}),
      };
      const other = before && isMap() && !wasIntro && before.subject !== map.subject,
        dir = before && !other ? Math.sign(map.bay - before.bay) : 0,
        moved = before && !wasIntro && from === "map" && dir;
      const oldKroko = { x: kroko.x, y: kroko.y, z: kroko.z, s: kroko.s, yaw: kroko.yaw },
        old = scene.isles.map((s) => ({ name: s.name, x: s.x, z: s.z, s: s.prop.s, ry: s.ry }));
      fetchIslands(map.subject);
      if (from !== "worlds") enter("map");
      core.resize();
      lastAnchors = "";
      level = 0;
      streak = 0;
      figureOf = null;
      board.tone(null);
      return new Promise((resolve) => {
        const arrive = () => {
          anchors(true);
          if (mode === "map") gestures.enter("map");
          resolve();
        };
        if (from === "worlds") return flyIn(arrive);
        if (other && !calm && from !== "hidden") {
          // over the sky into the other subject
          const start = now();
          sinkGoal = 0;
          camGoal = () => start;
          cam = {
            from: start,
            t: 0,
            dur: 1.25,
            style: "sky",
            side: 1,
            done: arrive,
            at: {
              u: 0.5,
              run: () => {
                scene.ox = 0;
                sink = 0;
                mapStyle();
                buildMap();
                anchors(false);
                core.bootT = 0.35;
                const p = mapPose();
                if (cam) cam.from = p;
                camGoal = mapPose;
              },
            },
          };
          return;
        }
        if (moved) {
          scene.ox += dir * span();
        } else if (dir || other) scene.ox = 0;
        mapStyle();
        buildMap(moved && !calm ? old : null);
        sinkGoal = 0;
        if (from === "play" && !dir && !other && !calm) {
          sink = sunk;
          dive();
        } else sink = 0;
        anchors(false);
        // From the task, or after another choice, he surfs on from where he is
        if ((from === "play" || from === "map") && !dir && !other && !wasIntro && !calm) {
          Object.assign(kroko, oldKroko);
          ride(scene.here, 1);
        }
        if (moved && !calm) {
          const isl = scene.here;
          Object.assign(kroko, oldKroko);
          ride(isl, 1.15);
          pan = { from: scene.ox - dir * span() };
          fly(mapPose, 1.15, {
            style: "pan",
            done: () => {
              pan = null;
              const r = trip;
              if (r) finishRide();
              buildMap();
              arrive();
            },
          });
          return;
        }
        if (wasIntro && !calm) {
          Object.assign(kroko, oldKroko);
          const start = titleRect;
          ride(scene.here, 2.6);
          if (trip) Object.assign(trip, { hop: 0.4, soft: 3.5 });
          voyage(start, 2.8, arrive);
          return;
        }
        if (from === "hidden" && o.arrive && !calm) {
          apply({ eye: vec(scene.ox - 5, 1.5, 62), at: vec(scene.ox, 5, -60), fov: 0.8 });
          fly(mapPose, 1.5, { done: arrive });
          core.bootT = 0;
          intro = null;
          return;
        }
        if (from === "hidden" || inParty || from === "surf" || calm) {
          fly(mapPose, inParty ? 1.1 : 0, { done: arrive });
          if (from === "hidden" || from === "surf") apply(mapPose());
          return;
        }
        fly(mapPose, from === "play" ? 1.05 : 0.5, { done: arrive });
      });
    },
    /**
     * The worlds from above. worlds: [{ id, theme, done, soon }]. onAnchors gets [{ id, x, y, near, visible, chosen
     * }] in every changed frame.
     * showMap() from here flies into the chosen world.
     */
    showWorlds(o) {
      const from = mode,
        near = from !== "hidden" && from !== "surf" && scene.star && !calm ? { ...scene.star } : null;
      worldInset = o.inset || {};
      if (near) sinkGoal = 0;
      const open = () => {
        onWorlds = o.onAnchors || null;
        lastMarks = "";
        worlds.build(
          o.worlds.map((w) => ({ ...w, emblem: emblem[w.theme?.emblem] })),
          o.current,
        );
      };
      const set = () => {
        dark();
        map && map.onAnchors && anchors(false);
        enter("worlds");
        core.resize();
        sink = sinkGoal = 0;
        rider.reset();
        kroko.board(false);
        kroko.play("idle");
        core.sun.r = 0.075;
        core.sun.dir.set(-0.34, 0.075, -1).normalize();
        trail.reset();
        open();
        core.setLook(LOOKS.voyage, near ? 0.9 : 0);
      };
      if (!near) {
        set();
        const p = () => worlds.pose(worldInset);
        apply(p());
        camGoal = p;
        return Promise.resolve();
      }
      enter("map");
      anchors(false);
      restless = 3;
      core.setLook(LOOKS.voyage, 1.2);
      return new Promise((done) =>
        fly(() => worlds.match(near.x, near.z, near.s), 0.75, {
          style: "in",
          done: () => {
            if (mode !== "map" || scene.star?.x !== near.x) return done();
            set();
            const w = worlds.chosen;
            apply(worlds.match(w.x, w.z, 1.5));
            fly(() => worlds.pose(worldInset), 0.95, { style: "out", done });
          },
        }),
      );
    },
    get onTitle() {
      return !!intro;
    },
    turnWorlds(id) {
      if (mode === "worlds") {
        worlds.turn(id);
        restless = 2;
      }
    },
    /** The opening. figure: free rectangle for Kroko. Stays with a floating Kroko until the next call. */
    showTitle({ figure, face: f = "down", quick = false, map: place } = {}) {
      if (place) {
        map = { inset: {}, ...place };
        fetchIslands(map.subject);
      }
      defaults();
      mapStyle();
      enter("map");
      core.resize();
      figureOf = figure || null;
      faceOf = typeof f === "function" ? f : () => f;
      scene.ox = 0;
      sink = sinkGoal = 0;
      buildMap();
      const spot = floatSpot();
      Object.assign(kroko, spot);
      kroko.board(true);
      rider.stop();
      kroko.play("surf", { fade: 0 });
      intro = { t: 0, spot, landed: false };
      const pose = () => {
        const r = figureOf && figureOf();
        if (r && r.height > 8) titleRect = { x: r.x, y: r.y, width: r.width, height: r.height };
        return focusPose(intro ? intro.spot : spot, { eye: 0.7, rect: titleRect });
      };
      titleRect = { x: core.W * 0.3, y: core.H * 0.3, width: core.W * 0.4, height: core.H * 0.4 };
      if (calm || quick) {
        intro.landed = true;
        intro.t = 9;
        apply(pose());
        camGoal = pose;
        return Promise.resolve();
      }
      kroko.play("surf", { fade: 0 });
      lightTown(0.02);
      core.bootT = 0;
      kroko.x -= 60;
      apply({ eye: vec(scene.ox - 3, 0.95, 96), at: vec(scene.ox + 6, 3.4, -80), fov: 0.95 });
      restless = 5;
      return new Promise((done) => {
        fly(pose, 3.1, { done });
      });
    },
    /**
     * Kroko on an island, seen from close. figure: function returning his free rectangle; face: where the board
     * stands.
     */
    showPlay({ island, figure, face: f = "right", map: place, land: ashore = false } = {}) {
      onLand = ashore;
      faceOf = typeof f === "function" ? f : () => f;
      if (mode === "worlds") enter("hidden");
      // An island of another bay: go there first
      if (
        place &&
        (!map || map.subject !== place.subject || map.bay !== (place.bay || 0) || (island && !spots[island]))
      ) {
        map = { inset: {}, finale: null, ...place, bay: place.bay || 0, theme: place.theme || themeOf({}) };
        scene.ox = 0;
        scene.isles = [];
        if (mode !== "hidden") enter("hidden");
      }
      defaults();
      fetchIslands(map.subject);
      mapStyle();
      const from = mode;
      if (from === "hidden" || from === "surf") {
        enter("map");
        core.resize();
        if (!scene.isles.length || from === "surf") buildMap();
        apply(mapPose());
      } else if (from === "party") {
        enter("map");
        buildMap();
      } else {
        if (intro) {
          enter("map");
          buildMap();
        }
      }
      const goal = spots[island] || scene.here,
        same = mode === "play" && goal === scene.here,
        hidden = from === "hidden" || from === "surf";
      mode = "play";
      figureOf = figure || null;
      streak = 0;
      level = 0;
      restless = 2.5;
      pan = null;
      map.current = goal.id;
      anchors(false);
      wake();
      // Both ask for his place anew in every frame: after a change of size everything stands somewhere else
      const surfing = () =>
          focusPose(
            { ...rider.home(scene.here, true), zoom: rider.zoom, jump: rider.act?.h },
            { az: scene.here.ry * 0.5 },
          ),
        standing = () => focusPose(kroko, { az: scene.here.ry * 0.5, box: BOX.land, eye: 0.6 });
      if (ashore) {
        stand(goal);
        scene.here = goal;
        kroko.play("idle");
        turn();
        sinkGoal = 1;
        if (calm || hidden) {
          sink = 1;
          dive();
        }
        return new Promise((done) => fly(standing, hidden ? 0 : 0.95, { done }));
      }
      gestures.enter("");
      const begin = (done) => () => {
        if (mode === "play" && !onLand) gestures.enter("play", { fresh: true });
        done();
      };
      if (same) {
        gestures.enter("play");
        rider.start(goal, true, { face: yawTo(goal) });
        camGoal = surfing;
        return Promise.resolve();
      }
      const rides = ride(goal, 1.15);
      sinkGoal = 1;
      return new Promise((done) => {
        fly(surfing, hidden ? 0 : rides ? 1.4 : 0.95, { style: rides ? "follow" : "glide", done: begin(done) });
        if (calm || hidden) {
          sink = 1;
          dive();
        }
      });
    },
    /** Finishes a flight at once. */
    skip() {
      if (intro && !intro.landed) {
        intro.t = 2.71;
        lightTown(1);
        Object.assign(kroko, intro.spot);
      }
      if (trip) finishRide();
      if (cam && !(party.state && !party.state.hold)) {
        const c = cam;
        if (c.at) {
          c.at.run();
          c.at = null;
        }
        if (camGoal) apply(camGoal());
        if (cam === c) cam = null;
        c.done && c.done();
      }
      if (sink !== sinkGoal) {
        sink = sinkGoal;
        dive();
      }
      restless = 1;
    },
    /** source: function returning the rectangle of the HTML board { x, y, width, height, opacity? }, or null. */
    setBoard(source) {
      boardOf = source;
      board.set(source);
      restless = Math.max(restless, 0.6);
    },
    tone(name) {
      board.tone({ good: "#23e0a8", bad: "#ff8a3d", boss: NEON.pink, gold: NEON.gold }[name] || null);
      restless = Math.max(restless, 0.8);
    },
    mood(name, { streak: n, first = true } = {}) {
      if (mode !== "play" && mode !== "map") return;
      const good = name === "correct" || name === "cheer";
      if (name !== "idle") restless = 2.8;
      if (good) streak = n ?? 0;
      else if (name === "wrong") streak = 0;
      if (good && n === 5) sharks.leap(mode === "play");
      const before = level;
      if (good || name === "wrong") level = LEVELS.filter((v) => v && streak >= v).length;
      const here = scene.here,
        hot = level > 0,
        hue = hot ? NEON.gold : NEON.turquoise,
        k = here.s;
      if (good) {
        scene.beat = 1;
        board.burst(name === "cheer" || hot ? NEON.gold : "#23e0a8", level);
      }
      if (!rider.on) {
        if (!trip)
          kroko.play(
            name === "correct"
              ? "cheer1"
              : name === "cheer"
                ? pick(["cheer1", "cheer2", "cheer3"], Math.floor(Math.random() * 3))
                : name,
          );
      } else if (calm) {
        if (good) {
          kroko.over("correct", { part: "face" });
          core.wave(kroko.x, kroko.z, hue, 0.4, 2.2 * k, 2.4);
        }
        return;
      } else if (good) {
        const small = !first && name === "correct";
        if (gestures.right({ raised: level > before, small })) rider.stunt(level, { small });
      } else if (name === "wrong") {
        rider.wobble();
        gestures.wrong();
      } else if (name === "idle") {
        gestures.cancel();
        rider.cancel();
        kroko.over(null);
      } else kroko.over(name);
      if (!good || calm) return;
      core.wave(here.x, here.z, hue, hot ? 0.8 : 0.5, (hot ? 9 : 6.5) * k, 1.7);
      if (hot) {
        const id = setTimeout(
          () => mode === "play" && core.wave(here.x, here.z, NEON.turquoise, 0.55, 8 * k, 1.7),
          360,
        );
        pending.push(() => clearTimeout(id));
      }
      // A spray of sparks around his shoulders, the fountains follow with the jump
      core.burst(14 + level * 14, (i) => {
        const a = rand(0, 6.28),
          r = kroko.s;
        return [
          kroko.x,
          kroko.y + 1.4 * r,
          kroko.z - 0.3 * r,
          Math.cos(a) * rand(1.5, 4) * r,
          Math.sin(a) * rand(1.5, 4) * r,
          0,
          i % 2 ? rgb(NEON.second) : rgb(hue),
          rand(0.6, 1.1),
          rand(0.06, 0.12) * r,
          1.5 * r,
          1,
        ];
      });
    },
    /** Touching the water at a point of the window sends out a ring. */
    splash(px, py) {
      if (mode === "hidden" || mode === "surf" || calm) return;
      const t = Math.tan(rig.fov / 2),
        f = rig.at.subtract(rig.eye).normalize(),
        a = ((px / core.W) * 2 - 1 - rig.shiftX) * t * core.aspect,
        b = (1 - (py / core.H) * 2 - rig.shiftY) * t,
        d = f.add(core.right.scale(a)).add(core.up.scale(b));
      if (d.y > -0.02) return;
      const k = -rig.eye.y / d.y,
        x = rig.eye.x + d.x * k,
        z = rig.eye.z + d.z * k;
      if (k > 260) return;
      core.wave(x, z, NEON.turquoise, 0.5, 1.2 + k * 0.11, 1.3);
      restless = Math.max(restless, 1.4);
      core.burst(7, () => [
        x,
        0.1,
        z,
        rand(-1, 1) * k * 0.05,
        rand(0.8, 2) * k * 0.05,
        rand(-1, 1) * k * 0.05,
        [0.6, 0.95, 1],
        0.6,
        0.0035 * k,
        0.12 * k,
      ]);
    },
    get rescue() {
      return rescue;
    },
    /** fn returns the beat of the music as a growing number (one per beat), or null while it is silent. */
    set clock(fn) {
      core.clock = fn;
    },
    /** gear: one of the wearable parts, "mirror" for golden lenses, or null. The shades are always on. */
    setGear(name) {
      kroko.setGear(name);
      core.dress();
      restless = Math.max(restless, 1.5);
    },
    /** Kroko beside a closed chest. celebrate("level") opens it. */
    showChest({ figure } = {}) {
      defaults();
      const from = mode;
      if (!isMap()) {
        enter("map");
        core.resize();
        buildMap();
        apply(mapPose());
      } else if (intro || pan || party.state) {
        enter("map");
        buildMap();
      }
      if (trip) finishRide();
      mode = "party";
      figureOf = figure || null;
      anchors(false);
      sinkGoal = 1;
      party.start("level", { hold: true });
      if (calm) {
        sink = 1;
        dive();
      }
      kroko.play("wave");
      restless = 3;
      wake();
      return new Promise((done) => fly(() => shifted(party.camera(0)), from === "hidden" ? 0 : 1, { done }));
    },
    celebrate(kind, { figure } = {}) {
      defaults();
      restless = 9;
      if (figure) figureOf = figure;
      const chest = party.state && party.state.hold && kind === "level";
      if (chest) {
        cam = null;
        party.open();
      } else {
        if (!isMap() || party.state || intro || pan) enter("map");
        if (trip) finishRide();
        if (kind === "world" && !map.finale) map.finale = { id: "finale", done: true };
        core.resize();
        buildMap();
        mode = "party";
        anchors(false);
        sink = sinkGoal = 1;
        party.start(kind);
        dive();
        cam = null;
        wake();
      }
      return new Promise((done) => pending.push(done));
    },
    /** Fetches the ride with its props. It has to be done before surf() can start. */
    async loadSurf() {
      if (surfModule) return;
      const [view, { SURF_PROPS }] = await Promise.all([import("./surf-view.js"), import("./surf-props.js")]);
      if (surfModule) return;
      for (const [name, make] of Object.entries(SURF_PROPS)) core.addTemplate(name, make());
      surfModule = view;
    },
    surf(o = {}) {
      enter("surf");
      core.setLook(LOOKS[surfModule.SURF_LOOKS[(o.stage || 1) - 1]] || LOOKS.sunset, 0.6);
      board.set(null);
      core.resize();
      scene.sway = [];
      drift = [];
      figureOf = null;
      camGoal = null;
      sink = sinkGoal = 0;
      dark();
      rider.reset();
      core.sun.r = 0.15 * core.P.sunScale;
      core.sun.dir.set(0, 0.085, -1).normalize();
      surf = surfModule.startSurf(core, kroko, trail, extra, o);
      return surf.api;
    },
    set onHead(fn) {
      onHead = fn;
      lastHead = "";
    },
    hide() {
      enter("hidden");
    },
    dispose() {
      if (!alive) return;
      alive = false;
      clearTimeout(boatTimer);
      if (cam?.done) cam.done();
      release();
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
      removeEventListener("pointermove", onPoint);
      removeEventListener("keydown", typed, true);
      removeEventListener("keydown", onKey, true);
      removeEventListener("input", typed, true);
      removeEventListener("pointerdown", tapped, true);
      watch.disconnect();
      surf = null;
      core.dispose();
    },
    stats() {
      return {
        fps: Math.round(core.fps),
        mode: mode === "party" ? "party" : mode,
        clip: kroko.clip,
        surfing: kroko.riding,
        stunt: rider.name,
        gesture: kroko.gesturing,
        drawCalls: core.drawCalls || 0,
        triangles: Math.round(core.scene.getActiveIndices() / 3),
        quality: core.level,
        tier: core.q.tier,
        moving: !!(cam || trip || pan),
      };
    },
    // For the demo page and the browser test only
    debug: {
      step,
      core,
      get trip() {
        return trip;
      },
      get cam() {
        return cam;
      },
      kroko,
      rider,
      gestures,
      gesture,
      S: scene,
      get surf() {
        return surf;
      },
      party,
      sharks,
    },
  };
  // Down from the open sea into the chosen world: close up on its landmark, cut to the same view in the bay, and on
  function flyIn(arrive) {
    const w = worlds.chosen,
      open = () => {
        enter("map");
        scene.ox = 0;
        sink = sinkGoal = 0;
        onWorlds = null;
        buildMap();
        anchors(false);
      };
    if (calm || !w || w.soon) {
      mapStyle();
      mode = "map";
      worlds.stop();
      open();
      mapStyle();
      fly(mapPose, 0, { done: arrive });
      return;
    }
    mode = "worlds";
    onWorlds && onWorlds([]);
    onWorlds = null;
    core.setLook(lookOf(map.theme), 1.5);
    const s = 1.5;
    fly(() => worlds.match(w.x, w.z, s), 0.85, {
      style: "in",
      done: () => {
        if (mode !== "worlds") return arrive();
        worlds.stop();
        open();
        const g = scene.star || scene.here;
        apply(worlds.match(g.x, g.z, g.s));
        fly(mapPose, 1, { style: "out", done: arrive });
      },
    });
  }
  // Neighbouring bays are just out of sight of each other
  const span = () => {
    const L = layout || mapLayout(core.W, core.H, map.inset, false),
      far = Math.max(...scene.isles.filter((s) => !s.fin).map((s) => L.height - s.z), 40);
    return 2 * Math.tan(L.fov / 2) * core.aspect * far * 1.12 + 12;
  };
  return api;
}
