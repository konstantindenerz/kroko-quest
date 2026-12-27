// The stage: one engine and one canvas behind the HTML. See CONTRACT.md for the public API.
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { createCore, clamp, mix, ease } from "./core.js";
import { loadGlb, readTemplates } from "./glb.js";
import { STANDINS, EXTRAS } from "./standins.js";
import { bounds, Kit } from "./geometry.js";
import { createKroko } from "./kroko.js";
import { startSurf } from "./surf-view.js";
import { LOOKS, DEFAULT_LOOK, rgb } from "./palette.js";

const ISLES = ["island.a", "island.b", "island.c", "island.d"];
// Islands are placed by where they should appear on screen: [x, y, width] as a share of the picture (x, y from -1 to 1).
const LAYOUT = {
  portrait: { horizon: 0.66, fov: 0.92, height: 17, sun: 0.085, sunX: 0.1, isles: [[-0.36, -0.66, 0.5], [0.4, -0.40, 0.46], [-0.4, -0.12, 0.42], [0.42, 0.10, 0.38], [-0.12, 0.36, 0.5]] },
  landscape: { horizon: 0.5, fov: 0.8, height: 15, sun: 0.105, sunX: 0.12, isles: [[-0.66, -0.6, 0.27], [-0.37, -0.03, 0.22], [0.04, -0.54, 0.26], [0.27, 0.05, 0.21], [0.7, -0.28, 0.3]] },
};
const LABEL = 62; // height in px that the app's label needs below each island
// Map windows inside the page: islands are packed in pixels so that a label fits below every one of them.
// spots: [centre x, front edge y, width] in px. Four islands in two staggered columns, or side by side in wide windows.
function snugLayout(W, H, finale) {
  const n = finale ? 5 : 4, row = W / n >= 150 && W / H > 1.35, spots = [], sky = (row ? 0.22 : finale ? 0.125 : 0.14) * H;
  if (row) {
    const front = H - LABEL - 6, step = Math.min(0.2 * H, 80);
    for (let i = 0; i < n; i++) { const y = front - (i % 2 ? step : 0); spots.push([(i + 0.5) * W / n, y, Math.min(0.94 * W / n, (y - 0.3 * sky) / 0.92)]); }
    if (!finale) spots.push([W * 0.5, sky + 0.07 * H, 0.1 * W]);
  } else {
    const front = H - LABEL - 2, step = 0.06 * H, top = (finale ? 0.2 : 0.07) * H, pitch = (front - step + LABEL - top) / 2, size = Math.min(0.42 * W, (pitch - LABEL) / 0.88), side = finale ? 0.2 : 0.235;
    for (const [x, up] of [[side, 0], [1 - side, step], [side, pitch], [1 - side, pitch + step]]) spots.push([x * W, front - up, size]);
    spots.push(finale ? [W * 0.5, sky + 0.05 * H, 0.22 * W] : [W * 0.5, sky + 0.05 * H, 0.2 * W]);
  }
  return { snug: true, row, horizon: 1 - 2 * sky / H, fov: row ? 0.6 : 1, height: 9, sun: row ? 0.075 : 0.1, sunX: row ? 0.16 : 0.17, spots };
}
const rand = (a, b) => a + Math.random() * (b - a);

export async function createStage(canvas, { reducedMotion = false, baseUrl = "./", look, quality, onError } = {}) {
  let core = null;
  try {
    // Checked on a spare canvas so that a failure leaves the real one untouched
    const probe = document.createElement("canvas").getContext("webgl2"); if (!probe) return null; probe.getExtension("WEBGL_lose_context")?.loseContext();
    // Rewards stay golden in every mood
    const L = LOOKS[look] || LOOKS[DEFAULT_LOOK], tint = (name, c, top) => L.tint[name] && !/^(chest|coin|trophy)/.test(top) ? rgb(L.tint[name]) : c;
    const at = p => baseUrl.replace(/\/?$/, "/") + "models/" + p;
    const [figure, world] = await Promise.all([loadGlb(at("kroko.glb")), loadGlb(at("world.glb")).then(g => readTemplates(g, tint)).catch(e => { onError && onError(e); return {}; })]);
    // The lid's wooden bottom lies exactly in the plane of its gold frame; lift it a little so the two do not flicker
    for (const p of world.chest?.kids.lid?.parts || []) if (p.mat === "matte") p.positions.forEach((v, i) => { if (i % 3 === 1 && Math.abs(v) < 0.001) p.positions[i] = 0.006; });
    core = createCore(canvas, { reducedMotion, look, quality }); if (!core) return null;
    return build(core, canvas, figure, world, reducedMotion);
  } catch (e) { onError ? onError(e) : console.info("Stage unavailable:", e && e.message); try { core && core.dispose(); } catch { /* engine already gone */ } return null; }
}

function build(core, canvas, figure, world, calm) {
  const drive = { wait: 5, u: 0, dir: -1, o: null };
  const { rig, props } = core, NEON = core.P.hue, sizes = {};
  for (const [name, make] of Object.entries(STANDINS)) { const t = world[name] || make(); sizes[name] = bounds(t); core.addTemplate(name, t); }
  for (const [name, make] of Object.entries(EXTRAS)) core.addTemplate(name, make());
  core.addTemplate("x.sand", new Kit().lathe([[1.5, -0.3], [1.35, 0.02], [0.7, 0.16], [0, 0.18]], 20, { color: "#b98f8a" }).done());
  const kroko = createKroko(core, figure); kroko.side = Math.PI / 2; // surf stance: the board points along the local x axis
  for (const t of core.tubes) if (t.ring || t.mesh.name === "x.pad") t.delay = 0.9;
  for (const m of props.meshes("skyline")) if (m.tube) m.tube.gain = 0.75;
  const neonSize = sizes["flamingo.neon"], quarter = neonSize.hi[2] - neonSize.lo[2] > neonSize.hi[0] - neonSize.lo[0] ? Math.PI / 2 : 0; // the sign may be modelled in side view
  const tubesOf = n => props.meshes(n).filter(m => m.tube).map(m => m.tube);

  let mode = "hidden", map = null, layout = null, isles = [], spots = {}, here = null, sway = [], bobbing = [], shaft = [], trip = null, party = null, surf = null, rect = null, coast = null, streak = 0, camFrom = null, camT = 1, lastAnchors = "", raf = 0, last = 0, alive = true, lost = false, moodUntil = 0, moodName = "idle", clear = [];

  // ------------------------------------------------------------ light shapes that are reused
  const beams = [0, 1, 2, 3].map(i => { const m = core.shape("quad", 0, [NEON.turquoise, "#cfe6ff", NEON.orange, NEON.cyan][i]); m.fx.optional = true; return m; });
  const columns = [0, 1, 2, 3, 4].map(() => core.shape("column", 3, NEON.gold));
  const lasers = Array.from({ length: 6 }, (_, i) => { const m = core.shape("quad", 0, [NEON.turquoise, NEON.orange, NEON.cyan, NEON.gold, NEON.turquoise, NEON.pink][i]); m.fx.optional = true; return m; });
  const spotsFx = Array.from({ length: 6 }, (_, i) => core.shape("flat", 1, [NEON.turquoise, NEON.orange, NEON.cyan, NEON.gold, NEON.cyan, NEON.pink][i]));
  const shine = core.shape("column", 3, "#ffdf8a"), aura = core.shape("quad", 6, "#ffcf6a"), under = core.shape("flat", 6, NEON.turquoise), pool = core.shape("flat", 2, NEON.turquoise);
  const extra = { lines: core.shape("lines", 4, "#9fe9ff"), halo: core.shape("flat", 6, NEON.cyan) }; extra.lines.fx.optional = true;
  const heads = [0, 1, 2, 3].map(() => core.shape("quad", 0, "#ffe9b8")); // two pairs of headlight beams
  const dark = () => { for (const m of [...beams, ...heads, ...columns, ...lasers, ...spotsFx, shine, aura, under, pool]) m.fx.a = 0; };

  // Glowing ribbon behind the board
  const TN = 44, tp = new Float32Array(TN * 6), tu = new Float32Array(TN * 4), ti = [];
  for (let i = 0; i < TN; i++) { tu.set([0, i / (TN - 1), 1, i / (TN - 1)], i * 4); if (i < TN - 1) ti.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); }
  const ribbon = core.shape({ positions: tp, uvs: tu, indices: ti, dynamic: true }, 5, NEON.turquoise);
  let pts = [];
  const trail = {
    reset() { pts = []; ribbon.fx.a = 0; },
    // Course mode: everything behind the board drifts away along +z
    push(x, y, dz, a) { for (const p of pts) p.z += dz; this.point(x, y, 0.5, a, 0.3); },
    point(x, y, z, a, w) {
      const h = pts[0]; if (!h || Math.hypot(h.x - x, h.y - y, h.z - z) > w * 0.9) pts.unshift({ x, y, z }); else if (pts.length === 1) Object.assign(h, { x, y, z }); if (pts.length > TN - 1) pts.length = TN - 1;
      const head = { x, y, z }, all = [head, ...pts];
      for (let i = 0; i < TN; i++) { const p = all[Math.min(i, all.length - 1)], q = all[Math.min(i + 1, all.length - 1)], o = all[Math.max(0, Math.min(i, all.length - 1) - 1)]; let nx = -(q.z - o.z), nz = q.x - o.x; const l = Math.hypot(nx, nz) || 1, W = w * (1 + i * 0.02); nx *= W / l; nz *= W / l; tp.set([p.x - nx, p.y, p.z - nz, p.x + nx, p.y, p.z + nz], i * 6); }
      ribbon.updateVerticesData("position", tp); ribbon.fx.a = a;
    },
    fade(dt) { ribbon.fx.a = Math.max(0, ribbon.fx.a - dt * 1.6); },
  };

  // ------------------------------------------------------------ shared scenery
  core.skyline = (z, s, x = 0, copies = 3) => { const w = (sizes.skyline.hi[0] - sizes.skyline.lo[0]) * s * 0.96, y = 9.2 / (sizes.skyline.hi[1] || 9.2); for (let i = 0; i < copies; i++) { const k = i - (copies - 1) / 2; props.put("skyline", { x: x + k * w, y: -0.4, z: z - Math.abs(k) * 12, s, sx: k % 2 ? -1 : 1, sy: y }); } };
  // The white car. Beams lie flat in front of it; pair 0 drives, pair 1 is parked or arrives at the celebration.
  const lightsOn = (o, pair, a) => { for (const i of [0, 1]) { const m = heads[pair * 2 + i], x = (i ? 0.55 : -0.55) * o.s, z = 1.9 * o.s; m.position.set(o.x + Math.cos(o.ry) * x + Math.sin(o.ry) * z, o.y + 0.32 * o.s, o.z - Math.sin(o.ry) * x + Math.cos(o.ry) * z); m.rotation.set(Math.PI / 2 - 0.02, o.ry, 0); m.scaling.set(1.5 * o.s, 6 * o.s, 1); m.fx.a = a; } };
  // Every now and then it cruises along the coast road below the skyline
  core.traffic = (dt, z, s, half, fresh) => {
    const y = 0.55 * s; if (fresh) props.put("x.road", { x: 0, y: y - 0.02, z, s, sx: half * 2.4 / s });
    if (calm) return; drive.wait -= dt; if (drive.wait > 0) { heads[0].fx.a = heads[1].fx.a = 0; if (drive.o && !fresh) { drive.o.s = 0.001; props.set(drive.o); props.turn(drive.o, 0); } return; }
    if (drive.wait + dt > 0) { drive.u = 0; drive.dir = -drive.dir; }
    drive.u += dt / 8; const x = drive.dir * mix(-1.15, 1.15, drive.u) * half, o = fresh ? null : drive.o, c = { x, y, z: z + 0.3 * s, s, ry: drive.dir * Math.PI / 2 };
    if (o) props.set(Object.assign(o, c)); else drive.o = props.put("car", c); props.turn(drive.o, core.time * 9); lightsOn(drive.o, 0, 0.55);
    if (drive.u >= 1) drive.wait = rand(14, 24);
  };
  const place = (nx, ny, L = layout) => { // picture position to a point on the water
    const t = Math.tan(L.fov / 2), p = Math.atan(L.horizon * t), c = Math.cos(p), s = Math.sin(p), dy = -s + ny * t * c, k = L.height / -dy;
    return { x: nx * t * core.aspect * k, z: -(c + ny * t * s) * k, depth: k };
  };
  const seat = (px, py, w, L) => { // island whose front edge touches the picture point and that looks w pixels wide
    const t = Math.tan(L.fov / 2), a = Math.atan(L.horizon * t), f = place(px / core.W * 2 - 1, 1 - py / core.H * 2, L); let s = 1, p = f;
    for (let i = 0; i < 6; i++) { s = w / core.W * 2 * t * core.aspect * p.depth / 6.3; const z = f.z - 3.15 * s, depth = L.height * Math.sin(a) - z * Math.cos(a); p = { x: (px / core.W * 2 - 1) * t * core.aspect * depth, z, depth }; }
    return { ...p, s };
  };
  const mapCamera = () => { const L = layout, p = Math.atan(L.horizon * Math.tan(L.fov / 2)); return { eye: new Vector3(0, L.height, 0), at: new Vector3(0, L.height - Math.sin(p) * 50, -Math.cos(p) * 50), fov: L.fov }; };
  const setCam = c => { rig.eye.copyFrom(c.eye); rig.at.copyFrom(c.at); rig.fov = c.fov; rig.roll = rig.shiftX = rig.shiftY = rig.shake = 0; };

  function buildMap(front = true) { // front: decoration close to the camera, left out for close-ups
    const land = core.aspect >= 1, full = !front || (land ? core.H > 560 : core.aspect < 0.7 && core.H > 640), all = [...map.islands, map.finale];
    const L = layout = full ? (land ? LAYOUT.landscape : LAYOUT.portrait) : snugLayout(core.W, core.H, map.finaleHere);
    props.clear(); sway = []; bobbing = []; core.glints = []; isles = []; spots = {}; dark(); trail.reset();
    core.dim = 1; core.sun.r = L.sun * core.P.sunScale; core.sun.dir.set(L.sunX, core.sun.r * 0.45, -1).normalize();
    all.forEach((d, i) => {
      const fin = i === all.length - 1, slot = (L.isles || L.spots)[fin ? 4 : i % 4], p = L.snug ? seat(...slot, L) : place(slot[0], slot[1]), nx = L.snug ? slot[0] / core.W * 2 - 1 : slot[0], s = L.snug ? p.s : slot[2] * 2 * Math.tan(L.fov / 2) * core.aspect * p.depth / 6.3;
      const gold = fin ? !!d.done : !!d.gold, isl = { id: d.id, x: p.x, z: p.z, s, gold, fin, i, ry: fin ? 0 : -nx * 0.35 };
      isles.push(isl); spots[d.id] = isl;
      isl.prop = props.put(fin ? "island.finale" : ISLES[i % 4], { x: p.x, z: p.z, s, ry: isl.ry });
      // The island brings its own ring of neon at the waterline: gold once mastered, turquoise before
      isl.tube = tubesOf(isl.prop.b.name).find(t => t.ring); if (isl.tube) core.setTubeColor(isl.tube, rgb(gold ? NEON.gold : NEON.turquoise));
      isl.hue = gold ? NEON.gold : NEON.turquoise;
      core.glints.push({ x: p.x, y: 1.1 * s, z: p.z + 2.6 * s, c: rgb(isl.hue), p: gold ? 0.75 : 0.42, size: 1.5 * s, isl });
      if (gold) { const c = columns[i % 5]; c.position.set(p.x, 0.2 * s, p.z); c.scaling.set(2.9 * s, 5.5 * s, 2.9 * s); }
    });
    here = spots[map.current] || isles[0];
    const add = (name, nx, ny, w, o = {}) => { const p = place(nx, ny), s = w * 2 * Math.tan(L.fov / 2) * core.aspect * p.depth / 3; return props.put(name, { x: p.x, z: p.z, s, ph: nx * 9 + ny * 5, y0: o.y || 0, y: o.y || 0, ...o }); };
    // The car is parked in front of the hotel; Kroko keeps the standing area
    const hotel = isles.find(o => o.prop.b.name === "island.b");
    if (hotel && front) { const c = Math.cos(hotel.ry), n = Math.sin(hotel.ry), s = hotel.s, car = props.put("car", { x: hotel.x + (1.42 * c + 1.17 * n) * s, y: 0.56 * s, z: hotel.z + (1.17 * c - 1.42 * n) * s, s: 0.5 * s, ry: hotel.ry + 0.84 }); props.turn(car, 0.4); }
    const palm = (n, x, y, w, ry) => { const o = add(n, x, y, w, { ry }); add("x.sand", x, y, w * 1.05); sway.push(o); };
    const bob = (n, x, y, w, ry) => bobbing.push(add(n, x, y, w, { ry }));
    if (L.snug) {
      const px = (x, y) => [x * 2 - 1, 1 - y * 2], sky = (1 - L.horizon) / 2;
      if (L.row) { bob("boat", ...px(0.42, sky + 0.05), 0.035, 1.2); palm("palm.b", ...px(0.03, sky + 0.09), 0.045, 1); palm("palm.a", ...px(0.97, sky + 0.08), 0.045, 2); if (front) sway.push(add("flamingo.a", ...px(0.5, 0.9), 0.05, { ry: -0.6, y: -0.2 })); add("flamingo.neon", ...px(map.finaleHere ? 0.4 : 0.375, sky + 0.13), 0.045, { ry: quarter }); }
      else { bob("boat", ...px(0.72, sky + 0.03), 0.07, 1.2); if (front) sway.push(add("flamingo.a", ...px(0.5, 0.7), 0.13, { ry: 0.5, y: -0.2 }), add("flamingo.b", ...px(0.535, 0.8), 0.13, { ry: -0.9, y: -0.2 })); add("flamingo.neon", ...px(0.5, 0.46), 0.11, { ry: quarter }); bob("flamingo.float", ...px(0.49, 0.95), 0.09, 0.6); }
    } else if (land) {
      palm("palm.b", -0.9, 0.16, 0.10, 1); palm("palm.a", 0.93, 0.2, 0.09, 2.4); palm("palm.a", 0.56, 0.33, 0.06, 0.4); palm("palm.b", -0.62, 0.32, 0.06, 2);
      if (front) sway.push(add("flamingo.a", -0.3, -0.7, 0.085, { ry: 0.7, y: -0.2 }), add("flamingo.b", -0.24, -0.62, 0.085, { ry: -0.9, y: -0.2 }), add("flamingo.a", 0.42, -0.72, 0.085, { ry: -0.6, y: -0.2 }));
      bob("boat", -0.05, 0.24, 0.09, 1.1); if (front) bob("flamingo.float", -0.42, -0.5, 0.075, 0.5); bob("buoy", 0.2, -0.05, 0.05, 0); bob("boat", 0.62, 0.38, 0.04, -1.2);
      add("flamingo.neon", -0.86, -0.12, 0.085, { ry: 0.3 + quarter }); add("neon.wave", 0.88, 0.0, 0.055, { ry: -0.3 });
    } else {
      palm("palm.b", 0.86, 0.27, 0.16, 1); palm("palm.a", -0.84, 0.13, 0.17, 0.3);
      if (front) sway.push(add("flamingo.a", 0.34, -0.70, 0.2, { ry: -0.5, y: -0.2 }), add("flamingo.b", 0.6, -0.74, 0.2, { ry: 0.8, y: -0.2 }));
      sway.push(add("flamingo.a", 0.72, 0.36, 0.09, { ry: 1.2, y: -0.2 }));
      bob("boat", 0.5, 0.44, 0.1, 1.15); if (front) bob("flamingo.float", -0.12, -0.36, 0.14, 0.6); bob("buoy", -0.05, 0.16, 0.08, 0);
      add("flamingo.neon", 0.88, -0.14, 0.17, { ry: -0.25 + quarter });
    }
    const far = 330, wide = 2 * far * Math.tan(L.fov / 2) * core.aspect; const sk = L.snug ? (L.row ? 3.6 : 3) : land ? 5.4 : Math.max(3.6, wide / 40);
    core.skyline(-far, sk, 0, wide > 700 ? 5 : 3);
    drive.o = null; coast = { z: -far + 12, s: sk * 0.95, half: wide / 2 }; drive.wait = Math.max(drive.wait, 3); core.traffic(0, coast.z, coast.s, coast.half, true);
    beams.forEach((b, i) => { b.position.set(wide * (-0.36 + i * 0.24), 2, -far - 14); b.scaling.set(16, land ? 130 : 105, 1); });
    stand(here); under.scaling.setAll(1);
  }
  function stand(isl) { // Kroko at the front of an island
    const left = isl.prop.b.name === "island.b" ? -0.35 : 0;
    kroko.s = isl.s * 1.55; kroko.x = isl.x + (Math.sin(isl.ry) * 1.6 + left) * isl.s; kroko.z = isl.z + Math.cos(isl.ry) * 1.6 * isl.s; kroko.y = 0.5 * isl.s; kroko.yaw = clamp(-isl.x * 0.02, -0.4, 0.4); kroko.roll = kroko.pitch = 0;
    kroko.board(false); core.boat.wake = 0; core.accent.light.position.set(kroko.x + isl.s, 3 * isl.s, kroko.z + 3 * isl.s); core.accent.color = rgb(isl.gold ? NEON.gold : NEON.turquoise); core.accent.power = 0.35;
  }
  function anchors(visible = true) {
    if (!map || !map.onAnchors) return; core.aim();
    const list = isles.filter(s => !s.fin || map.finaleHere).map(s => { const p = { ...core.project(s.x, 0, s.z + 3.35 * s.s), x: core.project(s.x, 0, s.z).x }, a = core.project(s.x - 3 * s.s, 0, s.z), b = core.project(s.x + 3 * s.s, 0, s.z); return { id: s.id, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, visible: visible && p.front, width: Math.round(b.x - a.x) }; });
    const k = JSON.stringify(list); if (k !== lastAnchors) { lastAnchors = k; map.onAnchors(list); }
  }

  // ------------------------------------------------------------ mode changes
  const settle = () => { if (trip) { const r = trip.done; trip = null; r(); } if (party) { const r = party.done; party = null; core.resetLights(); r(); } clear.forEach(f => f()); clear = []; };
  function enter(m) {
    settle(); if (surf) { surf.close(); surf = null; } dark(); trail.reset(); kroko.board(false); kroko.speed = calm ? 0.6 : 1; rig.shiftX = rig.shiftY = rig.roll = rig.shake = 0; core.scroll = 0; core.accent.power = 0; core.boat.wake = 0; core.dim = 1; kroko.roll = kroko.pitch = 0;
    for (const r of core.ripples) r.p = 0;
    mode = m; camT = 1; canvas.style.visibility = m === "hidden" ? "hidden" : ""; wake();
  }

  // ------------------------------------------------------------ per-mode updates
  function tickMap(dt) {
    const t = core.time, m = calm ? 0 : 1;
    for (const o of sway) { o.rz = Math.sin(t * 0.8 + o.ph) * 0.035 * m; o.rx = Math.sin(t * 0.55 + o.ph * 2) * 0.02 * m; props.set(o); }
    for (const o of bobbing) { o.y = Math.sin(t * 1.1 + o.ph) * 0.05 * o.s * m; o.rz = Math.sin(t * 0.9 + o.ph) * 0.05 * m; props.set(o); }
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2) * m;
    for (const s of isles) if (s.tube) s.tube.gain = s === here ? 0.85 + 0.35 * pulse : s.gold ? 0.75 + 0.3 * (0.5 + 0.5 * Math.sin(t * 1.5 + s.i) * m) : 0.6;
    // Current island: a pool of light on the water around it
    pool.position.set(here.x, 0.03, here.z); pool.scaling.setAll(here.s * (4.9 + 0.12 * pulse)); pool.fx.c = rgb(here.gold ? NEON.gold : NEON.turquoise); pool.fx.a = mode === "map" ? (0.5 + 0.22 * pulse) * core.boot : 0;
    beams.forEach((b, i) => { b.rotation.z = Math.sin(t * (0.16 + i * 0.03) * m + i * 1.9) * 0.5; b.fx.a = party ? 0.17 * ease(party.t) : i % 3 ? 0 : 0.07 * core.boot; });
    if (!party) core.traffic(dt, coast.z, coast.s, coast.half);
    for (const s of isles) if (s.gold) { columns[s.i % 5].fx.a = (0.42 + 0.14 * Math.sin(t * 1.5 + s.i) * m) * core.boot; if (m && Math.random() < dt * 2.2) core.spark(s.x + rand(-2.4, 2.4) * s.s, 0.6 * s.s, s.z + rand(-2, 2) * s.s, 0, 0.9 * s.s, 0, rgb(NEON.gold), 2.2, 0.1 * s.s); }
    under.position.set(kroko.x, kroko.y + 0.04, kroko.z); under.scaling.setAll(1.25 * kroko.s); under.fx.a = trip ? 0 : 0.4 * core.boot;
    if (trip) {
      trip.t += dt; const u = clamp(trip.t / trip.dur), e = ease(u), a = trip.from, b = trip.to, q = 1 - e;
      const x = q * q * a.x + 2 * q * e * trip.mid.x + e * e * b.x, z = q * q * a.z + 2 * q * e * trip.mid.z + e * e * b.z, dx = x - kroko.x, dz = z - kroko.z;
      const hop = Math.max(0, 1 - Math.min(u, 1 - u) / 0.13), jump = Math.sin(clamp(Math.min(u, 1 - u) / 0.13) * Math.PI) * 0.7;
      kroko.s = mix(a.s, b.s, e); kroko.x = x; kroko.z = z; kroko.y = kroko.s * (mix(0.03, 0.42, hop) + jump * 0.35);
      if (Math.hypot(dx, dz) > 1e-4) { const want = Math.atan2(dx, dz); let d = want - trip.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); trip.yaw += d * Math.min(1, dt * 10); kroko.roll = clamp(-d * 0.8, -0.35, 0.35); core.boat.dx = Math.sin(trip.yaw); core.boat.dz = Math.cos(trip.yaw); }
      kroko.yaw = trip.yaw - kroko.side; kroko.pitch = kroko.roll; kroko.roll = 0; core.boat.x = x; core.boat.z = z; core.boat.wake = hop > 0.2 ? 0 : 0.9; trail.point(x, 0.12 * kroko.s, z, 0.8, 0.28 * kroko.s);
      if (hop < 0.3) core.burst(2, () => [x, 0.1, z, rand(-1.6, 1.6) * kroko.s, rand(1, 2.6) * kroko.s, rand(-1.6, 1.6) * kroko.s, [0.55, 0.9, 1], 0.6, 0.16 * kroko.s, 5 * kroko.s]);
      if (u >= 1) { const r = trip.done; here = trip.isl; trip = null; stand(here); kroko.play("wave"); if (!calm) core.wave(here.x, here.z, here.gold ? NEON.gold : NEON.turquoise, 0.5, 5 * here.s, 1.3); r(); }
    } else trail.fade(dt);
    if (camT < 1) { camT = Math.min(1, camT + dt / 0.9); const c = mapCamera(), e = ease(camT); Vector3.LerpToRef(camFrom.eye, c.eye, e, rig.eye); Vector3.LerpToRef(camFrom.at, c.at, e, rig.at); rig.fov = mix(camFrom.fov, c.fov, e); if (camT >= 1) anchors(); }
  }

  function buildPlay() {
    props.clear(); sway = []; bobbing = []; dark(); layout = null; core.sun.r = 0.1 * core.P.sunScale; core.sun.dir.set(core.aspect < 1 ? 0.22 : 0.42, 0.05, -1).normalize();
    core.dim = 0.86; props.put("x.pad", { x: 0, s: 1 }); core.skyline(-330, 5, 30, 3);
    for (const [n, x, z, s, ry] of [["palm.a", -7.5, -12, 1.5, 0.4], ["palm.b", 9, -17, 1.6, 2], ["palm.b", -13, -24, 1.7, 1]]) { sway.push(props.put(n, { x, z, s, ry, ph: x })); props.put("x.sand", { x, z, s: s * 1.2 }); }
    sway.push(props.put("flamingo.a", { x: 5.4, y: -0.3, z: -7, s: 1.1, ry: -0.8, ph: 3 }));
    core.glints = [{ x: 0, y: 0.6, z: 1.6, c: rgb(NEON.turquoise), p: 0.3, size: 1.3 }];
    Object.assign(kroko, { x: 0, y: 0.16, z: 0.1, s: 1, yaw: 0, roll: 0, pitch: 0 });
    core.accent.light.position.set(2.2, 2.6, 3.4); core.accent.color = rgb(NEON.turquoise); core.accent.power = 0.3; frame(rect);
  }
  function frame(r) { // camera so that Kroko fills the slot
    const b = r && r.height > 0 ? r : { x: core.W * 0.3, y: core.H * 0.1, width: core.W * 0.4, height: core.H * 0.3 }, x = b.x ?? b.left, y = b.y ?? b.top;
    rig.fov = 0.62; const t = 2 * Math.tan(rig.fov / 2), D = Math.max(2.4 * core.H / (t * b.height), 2.0 * core.H / (t * b.width));
    rig.at.set(0, 1.2, 0); rig.eye.set(0, 1.2 + D * 0.1, D); rig.roll = 0; rig.shiftX = (x + b.width / 2) / core.W * 2 - 1; rig.shiftY = 1 - (y + b.height / 2) / core.H * 2;
  }
  function tickPlay() {
    const t = core.time, m = calm ? 0 : 1; for (const o of sway) { o.rz = Math.sin(t * 0.7 + o.ph) * 0.03 * m; props.set(o); }
    for (const u of tubesOf("x.pad")) u.gain = 0.7 + 0.1 * Math.sin(t * 1.2) * m;
  }

  const SONG = [NEON.turquoise, NEON.orange, NEON.cyan, NEON.gold, NEON.turquoise, NEON.pink].map(rgb);
  function rocket(x, y, z, c, size) { // calm bloom: one soft burst that rains down
    const g = { x, y, z, c, p: 0, size: 26, live: true, t: 0 }; core.glints.push(g); party.lights.push(g);
    core.burst(46, (i, n) => { const a = i * 2.39996, h = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - h * h), v = size * rand(0.9, 1.05); return [x, y, z, Math.cos(a) * r * v, h * v, Math.sin(a) * r * v, i % 4 ? c : [1, 0.92, 0.75], rand(1.5, 2.3), size * 0.11, size * 0.16, 1]; });
  }
  const shot = [[2, 1.9, 10.5, 1.3, 1.1], [-3.4, 2.6, 8.6, 1.5, 1.1], [0.6, 2.2, 7.6, 1.45, 1]]; // eye x, y, z, target y, fov factor
  function startParty(kind, done) {
    buildMap(false); const big = kind === "world"; const isl = big ? isles[isles.length - 1] : here;
    here = isl; stand(isl); setCam(mapCamera());
    const s = isl.s, P = party = { kind, big, isl, t: 0, dur: calm ? 2.6 : big ? 8 : 5, done, lights: [], coins: [], next: big ? 2.9 : 0.7, opened: false, poured: 0, from: { eye: rig.eye.clone(), at: rig.at.clone(), fov: rig.fov } };
    const side = big ? 0 : 1.25; P.cx = isl.x + (big ? 1.5 : side) * s; P.cz = isl.z + (big ? 1.1 : 1.25) * s; kroko.x = isl.x - (big ? 0.9 : 0.85) * s; kroko.z = isl.z + 1.5 * s; kroko.yaw = big ? 0.1 : 0.55; kroko.s = s * 1.3;
    P.chest = props.put("chest", { x: P.cx, y: 0.5 * s, z: P.cz, s: s * (big ? 0.8 : 0.95), ry: -0.25 }); props.turn(P.chest, 0);
    P.sink = isles.filter(o => o !== isl && o.z > isl.z + s);  // would stand between camera and chest
    if (big) { P.cup = props.put("trophy", { x: isl.x + 0.35 * s, y: 0.5 * s, z: isl.z + 0.4 * s, s: 0.001 }); for (const [x, z, r, n] of [[-3.3, 2.2, 0.6, "flamingo.a"], [3.4, 2, -0.6, "flamingo.b"], [-4.2, 0.6, 0.9, "flamingo.b"], [4.3, 0.3, -0.9, "flamingo.a"]]) sway.push(props.put(n, { x: isl.x + x * s, y: -0.15 * s, z: isl.z + z * s, s: s * 0.9, ry: r, ph: x, fast: true })); }
    if (big) { props.put("x.road", { x: isl.x, y: 0.1 * s, z: isl.z + 4.5 * s, s: s * 0.85, sx: 60 }); P.car = props.put("car", { x: isl.x - 16 * s, y: 0.1 * s, z: isl.z + 4.2 * s, s: s * 0.72, ry: Math.PI / 2 }); }
    else P.ball = props.put("x.disco", { x: isl.x, y: 9 * s, z: isl.z + 0.4 * s, s: s * 0.8 });
    kroko.play("wave");
  }
  function tickParty(dt) {
    const P = party, s = P.isl.s, u = P.t += dt, m = calm ? 0 : 1, open = ease((u - (calm ? 0.2 : 1.1)) / 0.7), on = ease((u - 1.3) / 1);
    tickMap(dt); if (party !== P) return; under.fx.a = 0;
    for (const o of sway) if (o.fast) { o.rz = Math.sin(core.time * 3 + o.ph) * 0.08 * m; o.y = -0.15 * s + Math.abs(Math.sin(core.time * 3 + o.ph)) * 0.12 * s * m; props.set(o); }
    // Camera: glides from the overview to the chest, then keeps drifting slowly
    const wide = core.aspect < 1 ? 1.75 : P.big ? 1.4 : 1, k = calm ? 1 : ease(u / 1.7), drift = calm ? 0 : Math.sin((u - 1.6) * 0.45) * 0.9 * ease((u - 1.6) / 2);
    const eye = new Vector3(P.isl.x + (1.1 + drift) * s, (P.big ? 2.3 : 2.5) * s, P.isl.z + (1.4 + 7.4 * wide) * s), at = new Vector3(P.isl.x + 0.15 * s, (P.big ? 2.9 : 2.0) * s, P.isl.z);
    Vector3.LerpToRef(P.from.eye, eye, k, rig.eye); Vector3.LerpToRef(P.from.at, at, k, rig.at); rig.fov = mix(P.from.fov, core.aspect < 1 ? 0.86 : 0.78, k);
    props.turn(P.chest, -1.25 * open);
    if (open > 0.05 && !P.opened) { P.opened = true; kroko.play(P.big ? "cheer3" : "open", { then: "dance" }); if (m) core.wave(P.cx, P.cz, NEON.gold, 0.7, 6 * s, 1.6); }
    if (u < 1) for (const o of P.sink) { const y = -9 * o.s * ease(u / 0.9); o.prop.y = y; o.gold = false; columns[o.i % 5].fx.a = 0; props.set(o.prop); const g = core.glints.find(g => g.isl === o); if (g) g.p = 0; }
    // Coins leap out of the chest, land and stay
    const limit = Math.round((P.big ? 26 : 18) * (0.4 + 0.6 * core.q.sparks));
    if (open > 0.4 && P.poured < limit && u > P.next2 || (calm && !P.poured && open > 0.4)) { for (let i = 0; i < (calm ? 8 : 2); i++) { P.poured++; P.coins.push({ o: props.put("coin", { x: P.cx, y: 1.1 * s, z: P.cz, s: s * 0.42 }), vx: rand(-1.9, 1.7) * s, vy: rand(4.4, 6.6) * s, vz: rand(0.1, 1.9) * s, r: rand(3, 8) }); } P.next2 = u + 0.07; }
    if (P.next2 === undefined) P.next2 = 0;
    for (const c of P.coins) { const o = c.o; if (c.down) continue; c.vy -= 11 * s * dt; o.x += c.vx * dt; o.y += c.vy * dt; o.z += c.vz * dt; o.ry = (o.ry || 0) + c.r * dt; const floor = Math.hypot(o.x - P.isl.x, o.z - P.isl.z) < 2.9 * s ? 0.5 * s : -1 * s; if (o.y < floor && c.vy < 0) { if (c.vy < -2.6 * s && floor > 0) { o.y = floor; c.vy *= -0.38; c.vx *= 0.6; c.vz *= 0.6; } else { c.down = true; o.rx = floor > 0 ? 1.5 : 0; o.y = floor > 0 ? floor + 0.06 * s : -3 * s; } } props.set(o); }
    // Light from the chest
    shine.position.set(P.cx, 0.98 * s, P.cz + 0.12 * s); shine.scaling.set(0.55 * s, 3.4 * s, 0.12 * s); shine.fx.a = 0.16 * open * (0.85 + 0.15 * Math.sin(u * 3) * m); aura.position.set(P.cx, -0.4 * s, P.cz + 0.3 * s); aura.scaling.set(3.6 * s, 3.6 * s, 1); aura.fx.a = 0.2 * open;
    core.accent.light.position.set(P.cx, 2 * s, P.cz + 1.2 * s); core.accent.color = rgb(NEON.gold); core.accent.power = 0.35 + (P.big ? 0.3 : 0.5) * open;
    if (m && open > 0.3 && Math.random() < dt * 16 * core.q.sparks) core.spark(P.cx + rand(-0.5, 0.5) * s, 1.1 * s, P.cz, rand(-0.4, 0.4) * s, rand(1, 2.4) * s, rand(-0.2, 0.4) * s, rgb(NEON.gold), 1.6, 0.09 * s);
    if (!P.big) {
      // Disco: the lamps glide from colour to colour (one change in 1.4 s), spots wander, lasers sweep
      const b = P.ball; b.y = mix(8.5, 4.15, calm ? 1 : ease(u / 2)) * s; b.ry = u * 0.9 * m; props.set(b);
      const q = u / 1.4, i = Math.floor(q), f = ease((q - i) * 1.6), mixc = o => [0, 1, 2].map(k => mix(SONG[(i + o) % 6][k], SONG[(i + o + 1) % 6][k], calm ? 0 : f)), L = core.lamps;
      L.rim.diffuse.set(...mixc(0)); L.rim.intensity = mix(core.P.rimPower, 1.5, on); L.hemi.intensity = mix(core.P.hemi, core.P.hemi * 0.8, on);
      spotsFx.forEach((d, j) => { const a = u * 0.5 * m + j * 1.047, r = (1.2 + 0.9 * Math.sin(u * 0.4 * m + j * 2)) * s; d.position.set(P.isl.x + Math.cos(a) * r, 0.53 * s, P.isl.z + 0.4 * s + Math.sin(a) * r); d.scaling.setAll(0.62 * s); d.fx.a = 0.5 * on; });
      lasers.forEach((l, j) => { l.position.set(P.isl.x + (j < 3 ? -2.6 : 2.6) * s, 0.7 * s, P.isl.z - 2.2 * s); l.scaling.set(0.17 * s, 17 * s, 1); l.rotation.z = (j < 3 ? -1 : 1) * (0.18 + (j % 3) * 0.24 + 0.16 * Math.sin(u * (0.9 + j * 0.13) * m + j)); l.fx.a = 0.75 * on; });
    } else {
      // The car rolls in, brakes and turns its nose to the audience
      const a = calm ? 1 : clamp((u - 0.7) / 1.7), run = 1 - (1 - a) ** 2.2, stop = ease((a - 0.75) / 0.25), x = mix(-13, 0.75, run); P.car.x = P.isl.x + x * s; P.car.ry = Math.PI / 2 - 0.42 * stop; P.car.rx = a < 1 ? 0.02 * stop : 0; props.set(P.car); props.turn(P.car, x / 0.25); lightsOn(P.car, 1, 0.5);
      const up = ease((u - 1.7) / 1.6); P.cup.s = Math.max(0.001, s * 1.35 * up); P.cup.y = (0.5 + 1.5 * up + 0.06 * Math.sin(u * 2) * m) * s; P.cup.ry = u * 0.8 * m; props.set(P.cup);
      if (m && u > P.next && u < P.dur - 0.9) { P.next = u + rand(0.42, 0.62); const v = new Vector3(rand(-0.75, 0.75), rand(0.16, 0.5), -1), D = 150; rocket(rig.eye.x + v.x * D * Math.min(1, core.aspect) * 0.45, rig.eye.y + v.y * D * (core.aspect < 1 ? 0.95 : 0.6), rig.eye.z - D, SONG[Math.floor(rand(0, 5.4))], rand(17, 25)); }
      for (const g of P.lights) { g.t += dt; g.p = 1.15 * Math.min(1, g.t / 0.25) * Math.exp(-Math.max(0, g.t - 0.25) * 1.7); }
      core.glints = core.glints.filter(g => !(g.live && g.t > 2.6));
      // newest bursts first, so they win one of the limited reflection slots
      core.glints.sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0));
    }
    if (u >= P.dur) { const r = P.done; P.done = () => {}; r(); }
  }

  // ------------------------------------------------------------ loop
  function tick(now) {
    raf = 0; if (!alive || mode === "hidden" || document.hidden || lost) return; raf = requestAnimationFrame(tick);
    const gap = (now - last) / 1000; if (gap < 1 / 100) return; /* 120 Hz screens render every other frame */ last = now; if (gap > 0.5) core.skipFpsWindow(); else core.watchFps(gap);
    step(Math.min(gap, 0.05));
  }
  function step(dt) {
    if (mode === "surf") surf.update(dt); else if (mode === "party") tickParty(dt); else if (mode === "map") tickMap(dt); else if (mode === "play") tickPlay(dt);
    kroko.update(dt); core.render(dt);
  }
  function wake() { if (!raf && alive && mode !== "hidden" && !document.hidden && !lost) { last = performance.now(); core.skipFpsWindow(); raf = requestAnimationFrame(tick); } }
  const onVis = () => { if (!document.hidden) wake(); };
  const onSize = () => {
    if (!alive || !canvas.clientWidth) return; const w = core.W, h = core.H; core.resize(); if (Math.abs(core.W - w) < 1 && Math.abs(core.H - h) < 1) return;
    if (mode === "map") { const t = trip; trip = null; const goal = t ? t.isl : here; map.current = goal.id; buildMap(); setCam(mapCamera()); camT = 1; anchors(); if (t) t.done(); } else if (mode === "play") frame(rect);
  };
  document.addEventListener("visibilitychange", onVis); const watch = new ResizeObserver(onSize); watch.observe(canvas);
  core.engine.onContextLostObservable.add(() => { lost = true; }); core.engine.onContextRestoredObservable.add(() => { lost = false; core.setQuality(core.level); wake(); });

  core.ready(); canvas.style.visibility = "hidden";

  // ------------------------------------------------------------ public API
  return {
    showMap(o) {
      const soft = mode === "party" && !calm, from = soft && { eye: rig.eye.clone(), at: rig.at.clone(), fov: rig.fov };
      if (mode !== "map" || trip) enter("map"); map = { ...o, islands: o.islands || [], finaleHere: !!o.finale, finale: o.finale || { id: "finale", done: false } }; lastAnchors = ""; core.resize(); buildMap();
      if (soft) { camFrom = from; camT = 0; const c = mapCamera(); setCam(c); anchors(false); } else { setCam(mapCamera()); anchors(); }
      kroko.play("idle");
    },
    travel(id) {
      if (mode !== "map" || !spots[id]) return Promise.resolve(); if (trip) { const r = trip.done; trip = null; r(); }
      const isl = spots[id]; map.current = id;
      const a = { x: kroko.x, z: kroko.z, s: kroko.s }; if (isl === here && Math.hypot(a.x - isl.x, a.z - isl.z) < 3 * isl.s) { stand(isl); return Promise.resolve(); }
      if (calm) { here = isl; stand(isl); return Promise.resolve(); }
      const yaw = kroko.yaw + kroko.side; here = isl; stand(isl); const b = { x: kroko.x, z: kroko.z, s: kroko.s }, d = Math.hypot(b.x - a.x, b.z - a.z); Object.assign(kroko, { x: a.x, z: a.z, s: a.s, yaw: yaw - kroko.side });
      kroko.board(true); kroko.play("surf", { fade: 0.15 }); trail.reset();
      const side = b.x > a.x ? 1 : -1, near = Math.max(a.z, b.z);
      return new Promise(done => { trip = { isl, from: a, to: b, mid: { x: (a.x + b.x) / 2 + side * d * 0.12, z: mix((a.z + b.z) / 2, near, 0.75) + 1.2 * a.s }, t: 0, dur: clamp(0.95 + d / 160, 1, 1.5), yaw, done }; });
    },
    showPlay({ rect: r } = {}) { if (mode !== "play") { enter("play"); } streak = 0; rect = r; core.resize(); buildPlay(); kroko.play("idle"); },
    setRect(r) { rect = r; if (mode === "play") frame(r); },
    mood(name, { streak: n } = {}) {
      if (mode === "hidden" || mode === "surf" || mode === "party") return;
      streak = name === "correct" || name === "cheer" ? n ?? 0 : 0;
      kroko.play(name === "cheer" ? ["cheer1", "cheer2", "cheer3"][Math.floor(Math.random() * 3)] : name === "correct" && streak >= 5 ? "cheer2" : name);
      if ((name === "correct" || name === "cheer") && mode === "play" && !calm) {
        const hot = streak >= 3; core.wave(0, 0, hot ? NEON.gold : NEON.turquoise, hot ? 0.75 : 0.42, hot ? 9 : 6, hot ? 1.9 : 1.4);
        if (hot) { const id = setTimeout(() => mode === "play" && core.wave(0, 0, NEON.turquoise, 0.55, 9, 1.8), 380); clear.push(() => clearTimeout(id)); }
        const c = rgb(hot ? NEON.gold : NEON.turquoise); core.burst(hot ? 26 : 10, () => { const a = rand(0, 6.28); return [Math.cos(a) * 1.5, 0.25, Math.sin(a) * 1.5, Math.cos(a) * 0.3, rand(0.9, hot ? 2.6 : 1.6), Math.sin(a) * 0.3, c, rand(0.9, 1.6), 0.085]; });
      }
    },
    setGear(name) { kroko.setGear(name); },
    celebrate(kind) {
      if (!map) map = { islands: ["a", "b", "c", "d"].map(id => ({ id, stars: 3, gold: true })), current: "a", finale: { id: "finale", done: kind === "world" }, finaleHere: true };
      enter("party"); core.resize(); return new Promise(done => startParty(kind, done));
    },
    surf(o = {}) {
      enter("surf"); core.resize(); sway = []; bobbing = []; core.sun.r = 0.15 * core.P.sunScale; core.sun.dir.set(0, 0.085, -1).normalize(); surf = startSurf(core, kroko, trail, extra, o); return surf.api;
    },
    hide() { enter("hidden"); },
    dispose() { if (!alive) return; settle(); alive = false; cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", onVis); watch.disconnect(); if (surf) surf = null; core.dispose(); },
    stats() { return { fps: Math.round(core.fps), mode, clip: kroko.clip, drawCalls: core.drawCalls || 0, triangles: Math.round(core.scene.getActiveIndices() / 3), quality: core.level }; },
    // For the demo page and the browser test only
    debug: { step, core, kroko, get surf() { return surf; } },
  };
}
