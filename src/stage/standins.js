// Simple shapes for every template that world.glb does not (yet) provide. They stay as a fallback.
import { Kit } from "./geometry.js";
import { NEON } from "./palette.js";
import { rng } from "./surf-sim.js";

const SAND = "#e9c79a", SAND2 = "#b98a6a", ROCK = "#4b3f78", LEAF = "#1fae7d", LEAF2 = "#128a78", TRUNK = "#8a5a4a", DARK = "#1c1746", WHITE = "#f3f0ff", FLAMINGO = "#ff7ba8";

function palmInto(k, at, h, lean, scale = 1, fronds = 8) {
  const pts = Array.from({ length: 7 }, (_, i) => { const u = i / 6; return [at[0] + lean * u * u, at[1] + h * u, at[2]]; });
  k.tube(pts, u => (0.17 - 0.07 * u) * scale, { color: TRUNK });
  const top = pts[6];
  for (let i = 0; i < fronds; i++) k.leaf(1.9 * scale, 0.26 * scale, 0.42 + (i % 2) * 0.22, { at: top, rot: [0, i / fronds * 360 + 12, 0], color: i % 2 ? LEAF : LEAF2 });
  k.ball(0.13 * scale, { at: [top[0] + 0.12, top[1] - 0.14, 0.1], color: "#5c3a3a" }, 8);
}
function island(extra, ring = "#1ae4d7", top = 2.7) {
  const k = new Kit();
  k.lathe([[2.95, -1.2], [3.05, -0.1], [2.95, 0.12], [top, 0.4], [top * 0.8, 0.5], [0, 0.5]], 36, { color: SAND });
  k.lathe([[3.02, -1.2], [3.12, -0.2], [2.98, 0.02]], 36, { color: SAND2 });
  extra(k);
  k.ring(3.02, 0.05, { at: [0, 0.03, 0], mat: "neon", color: ring }, 48).mark(ring);
  return k.done();
}
function flamingo(headDown) {
  const k = new Kit();
  k.ball(0.42, { at: [0, 1.25, 0], scale: [0.75, 0.72, 1.15], color: FLAMINGO }).ball(0.2, { at: [0, 1.3, -0.5], scale: [0.6, 0.6, 1.3], color: "#e85a8c" });
  k.tube([[0.1, 0, 0], [0.1, 0.55, 0.05], [0.1, 1.05, 0]], 0.03, { color: "#e86a86" });
  k.tube(headDown ? [[-0.1, 0, 0], [-0.1, 0.55, 0.05], [-0.1, 1.05, 0]] : [[-0.1, 1.05, 0], [-0.1, 0.72, -0.28], [-0.1, 0.62, 0.02]], 0.03, { color: "#e86a86" });
  const neck = headDown ? [[0, 1.35, 0.4], [0, 1.6, 0.72], [0, 1.25, 0.98], [0, 0.7, 0.95]] : [[0, 1.35, 0.38], [0, 1.65, 0.68], [0, 2.0, 0.52], [0, 2.3, 0.45], [0, 2.38, 0.64]];
  k.tube(neck, 0.075, { color: FLAMINGO });
  const h = neck[neck.length - 1];
  k.ball(0.13, { at: h, color: FLAMINGO }, 10).lathe([[0.07, 0], [0.06, 0.12], [0, 0.26]], 8, { at: h, rot: [headDown ? 160 : 115, 0, 0], color: "#241a35" });
  return k.done();
}
function flamingoFloat() {
  const k = new Kit();
  k.ring(0.62, 0.27, { at: [0, 0.18, 0], color: "#ff86ae", mat: "gloss" }, 24);
  k.tube([[0, 0.3, 0.62], [0, 0.85, 0.85], [0, 1.25, 0.62], [0, 1.42, 0.72]], 0.13, { color: "#ff86ae", mat: "gloss" });
  k.ball(0.2, { at: [0, 1.45, 0.78], color: "#ff86ae", mat: "gloss" }).lathe([[0.1, 0], [0, 0.26]], 8, { at: [0, 1.4, 0.92], rot: [110, 0, 0], color: "#1b1433", mat: "gloss" });
  return k.done();
}
function skyline() {
  const k = new Kit(), r = rng(12);
  for (let i = 0; i < 46; i++) {
    const x = -50 + i * 2.2 + r() * 0.8, h = 2.5 + r() * 5 + 9 * Math.exp(-(((x + 16) / 9) ** 2)) * r() + 8 * Math.exp(-(((x - 20) / 10) ** 2)) * r(), w = 1.5 + r() * 1.6;
    k.box(w, h, 2, { at: [x, 0, -r() * 3], color: DARK });
    for (let y = 0.8; y < h - 0.5; y += 0.62) for (let c = -w / 2 + 0.3; c < w / 2 - 0.15; c += 0.45) if (r() < 0.32) k.box(0.16, 0.24, 0.05, { at: [x + c, y, 1.02], mat: "neon", color: r() < 0.75 ? "#ffcf8a" : NEON.cyan });
    if (r() < 0.22) k.box(0.12, h * 0.9, 0.12, { at: [x + w / 2, 0.1, 1], mat: "neon", color: r() < 0.7 ? NEON.turquoise : NEON.pink });
  }
  return k.done();
}
function sign(paint) { const k = new Kit(); k.tube([[-0.9, 0, 0], [-0.9, 1.3, 0]], 0.05, { color: DARK }).tube([[0.9, 0, 0], [0.9, 1.3, 0]], 0.05, { color: DARK }); paint(k); return k.done(); }
const arc = (w, h, n = 18, y0 = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * i / n; return [-Math.cos(a) * w, y0 + Math.sin(a) * h, 0]; });

export const STANDINS = {
  "island.a": () => island(k => { palmInto(k, [-1.5, 0.45, -0.9], 2.9, 0.5); k.ball(0.5, { at: [1.6, 0.5, -1], scale: [1, 0.7, 1], color: ROCK }, 8); }),
  "island.b": () => island(k => { palmInto(k, [1.6, 0.45, -0.8], 2.6, -0.5); palmInto(k, [0.9, 0.45, -1.5], 3.2, 0.3, 0.9); }),
  "island.c": () => island(k => { k.box(1.5, 0.9, 1.1, { at: [-1.2, 0.5, -1.1], color: "#2d6f86" }).lathe([[1.15, 0], [0, 0.7]], 4, { at: [-1.2, 1.4, -1.1], rot: [0, 45, 0], color: "#e07a4a" }); palmInto(k, [1.5, 0.45, -1], 2.7, 0.4); }),
  "island.d": () => island(k => { palmInto(k, [-1.4, 0.45, -1.2], 3.1, -0.4); k.ball(0.7, { at: [1.3, 0.4, -1.2], scale: [1.1, 0.9, 0.9], color: ROCK }, 7).ball(0.4, { at: [1.9, 0.4, -0.5], color: ROCK }, 7); }),
  "island.finale": () => island(k => {
    k.lathe([[1.9, 0.45], [1.8, 0.75], [0, 0.75]], 28, { at: [0, 0, -0.7], color: "#2a2160" }).ring(1.86, 0.045, { at: [0, 0.72, -0.7], mat: "neon", color: NEON.gold });
    palmInto(k, [-2.1, 0.4, -0.9], 3, -0.4); palmInto(k, [2.1, 0.4, -0.9], 3, 0.4);
  }),
  "palm.a": () => { const k = new Kit(); palmInto(k, [0, 0, 0], 3.4, 0.6); return k.done(); },
  "palm.b": () => { const k = new Kit(); palmInto(k, [0, 0, 0], 2.6, -0.45, 0.9, 7); return k.done(); },
  "flamingo.a": () => flamingo(false), "flamingo.b": () => flamingo(true), "flamingo.float": flamingoFloat, skyline,
  "flamingo.neon": () => sign(k => {
    const o = { mat: "neon", color: NEON.pink };
    k.tube([[-0.15, 1.2, 0], [-0.1, 1.9, 0]], 0.045, o).tube([[0.62, 2.0, 0], [0.3, 1.75, 0], [-0.2, 1.8, 0], [-0.42, 2.15, 0], [0, 2.4, 0], [0.62, 2.0, 0]], 0.05, o);
    k.tube([[-0.4, 2.2, 0], [-0.68, 2.55, 0], [-0.4, 2.85, 0], [-0.52, 3.15, 0], [-0.8, 3.1, 0]], 0.05, o).tube([[-0.8, 3.1, 0], [-0.98, 2.9, 0]], 0.05, { mat: "neon", color: NEON.turquoise });
  }),
  car: () => {
    const k = new Kit(), white = { color: "#f6f4ff", mat: "gloss" }, dark = { color: "#14122c", mat: "gloss" };
    const slab = (pts, w, o) => { // side outline [z, y] pulled out to the width w
      const v = [], t = [], n = pts.length, side = s => { const q = v.length; for (const [z, y] of pts) v.push([s * w / 2, y, z, s, 0, 0]); for (let i = 1; i < n - 1; i++) t.push(s < 0 ? [q, q + i + 1, q + i] : [q, q + i, q + i + 1]); }; side(1); side(-1);
      for (let i = 0; i < n; i++) { const [z0, y0] = pts[i], [z1, y1] = pts[(i + 1) % n], l = Math.hypot(z1 - z0, y1 - y0), ny = (z0 - z1) / l, nz = (y1 - y0) / l, q = v.length; v.push([w / 2, y0, z0, 0, -ny, -nz], [-w / 2, y0, z0, 0, -ny, -nz], [-w / 2, y1, z1, 0, -ny, -nz], [w / 2, y1, z1, 0, -ny, -nz]); t.push([q, q + 1, q + 2], [q, q + 2, q + 3]); }
      k.add(v, t, o);
    };
    slab([[2, 0.3], [2, 0.42], [0.7, 0.68], [-1.9, 0.8], [-2, 0.3]].reverse(), 1.8, white); slab([[0.85, 0.66], [0, 1.1], [-0.8, 1.12], [-1.7, 0.8]].reverse(), 1.45, dark);
    for (const s of [-1, 1]) k.box(0.4, 0.07, 0.05, { at: [s * 0.6, 0.38, 2], mat: "neon", color: "#fff1c9" }).box(0.6, 0.09, 0.05, { at: [s * 0.5, 0.6, -2], mat: "neon", color: "#ff4a4a" });
    for (const [id, x, z] of [["fl", 0.8, 1.25], ["fr", -0.8, 1.25], ["bl", 0.8, -1.25], ["br", -0.8, -1.25]]) {
      const w = new Kit(); w.lathe([[0, -0.13], [0.34, -0.13], [0.34, 0.13], [0, 0.13]], 14, { rot: [0, 0, 90], color: "#17152b" }); for (let i = 0; i < 3; i++) w.box(0.28, 0.4, 0.07, { at: [0, 0, 0], rot: [i * 60, 0, 0], color: "#cfd3e6" });
      k.kid("wheel." + id, [x, 0.34, z], w);
    }
    return k.done();
  },

  "neon.arch": () => { const k = new Kit(); k.tube(arc(1.7, 1.5, 20, 1.7), 0.07, { mat: "neon", color: NEON.turquoise }).tube(arc(1.45, 1.25, 20, 1.7), 0.045, { mat: "neon", color: NEON.orange }); for (const s of [-1, 1]) k.box(0.3, 1.75, 0.3, { at: [s * 1.6, 0, 0], color: DARK }); return k.done(); },
  "neon.palm": () => sign(k => { k.tube([[0, 1.2, 0], [0.1, 1.9, 0], [0.3, 2.5, 0]], 0.05, { mat: "neon", color: NEON.orange }); for (const a of [-60, -20, 25, 70]) { const r = a * Math.PI / 180; k.tube([[0.3, 2.5, 0], [0.3 + Math.sin(r) * 0.5, 2.55 + Math.cos(r) * 0.35, 0], [0.3 + Math.sin(r) * 0.95, 2.3 + Math.cos(r) * 0.3, 0]], 0.045, { mat: "neon", color: NEON.turquoise }); } }),
  "neon.wave": () => sign(k => { for (let j = 0; j < 2; j++) k.tube(Array.from({ length: 22 }, (_, i) => [-1.1 + i * 0.105, 1.6 + j * 0.35 + Math.sin(i * 0.6) * 0.16, 0]), 0.05, { mat: "neon", color: j ? NEON.turquoise : NEON.cyan }); }),
  lamp: () => { const k = new Kit(); k.tube([[0, 0, 0], [0, 2.4, 0]], 0.05, { color: DARK }).ball(0.2, { at: [0, 2.5, 0], mat: "neon", color: "#ffd9a0" }, 10); return k.done(); },
  chest: () => {
    const k = new Kit(), lid = new Kit(), wood = "#6b3a4e", metal = "#ffc65a";
    k.box(1.5, 0.62, 0.95, { color: wood }); for (const x of [-0.62, 0, 0.62]) k.box(0.14, 0.64, 0.99, { at: [x, 0, 0], color: metal, mat: "metal" });
    k.box(1.3, 0.02, 0.78, { at: [0, 0.62, 0], mat: "neon", color: NEON.gold });
    lid.box(1.54, 0.3, 0.99, { at: [0, 0, 0.48], color: wood }).box(1.3, 0.12, 0.7, { at: [0, 0.3, 0.48], color: wood }); for (const x of [-0.62, 0, 0.62]) lid.box(0.15, 0.32, 1.03, { at: [x, 0, 0.48], color: metal, mat: "metal" });
    k.kid("lid", [0, 0.64, -0.48], lid); return k.done();
  },
  trophy: () => { const k = new Kit(), g = "#ffc83d"; k.box(0.9, 0.3, 0.9, { color: DARK, mat: "gloss" }).lathe([[0.34, 0.3], [0.12, 0.45], [0.1, 0.75], [0.3, 0.9], [0.52, 1.25], [0.58, 1.75], [0.5, 1.75], [0.2, 1.1], [0, 1.05]], 24, { color: g, mat: "metal" }); for (const s of [-1, 1]) k.tube([[s * 0.52, 1.6, 0], [s * 0.85, 1.55, 0], [s * 0.8, 1.2, 0], [s * 0.4, 1.05, 0]], 0.05, { color: g, mat: "metal" }); return k.done(); },
  boat: () => { const k = new Kit(); k.box(1.5, 0.75, 4.2, { at: [0, -0.15, 0.3], color: WHITE, mat: "gloss" }).lathe([[0.75, -0.15], [0.8, 0.6], [0, 0.6]], 4, { at: [0, 0, -1.9], rot: [0, 0, 0], scale: [1, 1, 1.3], color: WHITE, mat: "gloss" }).box(1.2, 0.8, 1.5, { at: [0, 0.6, 0.8], color: "#24305e", mat: "gloss" }); for (const s of [-1, 1]) k.box(0.05, 0.08, 4.4, { at: [s * 0.77, 0.3, 0.2], mat: "neon", color: NEON.cyan }); return k.done(); },
  buoy: () => { const k = new Kit(); k.lathe([[0.4, -0.3], [0.52, 0.05], [0.45, 0.35], [0.2, 0.95], [0.12, 1.1], [0, 1.1]], 16, { color: "#ff6a3d", mat: "gloss" }).lathe([[0.36, 0.55], [0.27, 0.78]], 16, { color: WHITE, scale: 1.06 }).ball(0.13, { at: [0, 1.22, 0], mat: "neon", color: NEON.orange }, 8); return k.done(); },
  crate: () => { const k = new Kit(); k.box(1.15, 0.95, 1.15, { at: [0, -0.1, 0], color: "#a06a48" }); for (const y of [-0.12, 0.72]) k.box(1.22, 0.16, 1.22, { at: [0, y, 0], color: "#6e4238" }); for (const x of [-0.53, 0.53]) for (const z of [-0.53, 0.53]) k.box(0.16, 0.98, 0.16, { at: [x, -0.1, z], color: "#6e4238" }); return k.done(); },
  coin: () => { const k = new Kit(); k.lathe([[0, -0.05], [0.36, -0.05], [0.4, 0], [0.36, 0.05], [0, 0.05]], 20, { at: [0, 0.4, 0], rot: [90, 0, 0], color: NEON.gold, mat: "metal" }).ring(0.37, 0.035, { at: [0, 0.4, 0], rot: [90, 0, 0], mat: "neon", color: NEON.gold }, 18); return k.done(); },
  ramp: () => { const k = new Kit(); k.add([[-0.95, 0, 1.5, 0, 0.94, 0.34], [0.95, 0, 1.5, 0, 0.94, 0.34], [0.95, 1.1, -1.5, 0, 0.94, 0.34], [-0.95, 1.1, -1.5, 0, 0.94, 0.34], [-0.95, 0, -1.5, 0, 0, -1], [0.95, 0, -1.5, 0, 0, -1], [0.95, 1.1, -1.5, 0, 0, -1], [-0.95, 1.1, -1.5, 0, 0, -1]], [[0, 1, 2], [0, 2, 3], [5, 4, 7], [5, 7, 6]], { color: "#2b2f73", mat: "gloss" }); for (const s of [-1, 1]) k.tube([[s * 0.95, 0.03, 1.5], [s * 0.95, 1.13, -1.5]], 0.05, { mat: "neon", color: NEON.turquoise }); for (let i = 0; i < 3; i++) k.tube([[-0.45, 0.28 + i * 0.3, 0.78 - i * 0.82], [0, 0.45 + i * 0.3, 0.33 - i * 0.82], [0.45, 0.28 + i * 0.3, 0.78 - i * 0.82]], 0.045, { mat: "neon", color: NEON.orange }); return k.done(); },
};

export const EMBLEM = "#fefefe"; // placeholder colour of emblem tubes

// Stage-only props that never come from the file
export const EXTRAS = {
  // Coast road, one unit long
  "x.road": () => { const k = new Kit(); k.box(1, 0.5, 3.4, { at: [0, -0.5, 0], color: "#1a1540" }).box(1, 0.24, 0.12, { at: [0, 0, 1.6], color: "#4a3f86" }).box(1, 0.05, 0.05, { at: [0, 0.24, 1.6], mat: "neon", color: NEON.turquoise }); return k.done(); },
  // Emblems of the worlds, about 9 units high, facing the camera. The colour is replaced by the theme.
  "x.mast": () => {
    const k = new Kit(), o = { color: "#e9e4ff", mat: "gloss" }, neon = { mat: "neon", color: EMBLEM }, w = y => 0.95 * (1 - y / 9.6) + 0.07;
    k.lathe([[1.7, -0.6], [1.6, 0.35], [1.35, 0.5], [0, 0.5]], 18, { color: "#4a3f86" });
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.tube([[a * w(0.4), 0.4, b * w(0.4)], [a * w(8), 8, b * w(8)]], 0.07, o, 5);
    for (let i = 0; i < 6; i++) { const y = 0.5 + i * 1.22, y2 = y + 1.22, r = w(y), q = w(y2); for (const s of [-1, 1]) { k.tube([[-r, y, s * r], [q, y2, s * q]], 0.04, o, 4).tube([[r, y, s * r], [-q, y2, s * q]], 0.04, o, 4).tube([[s * r, y, -r], [s * q, y2, q]], 0.04, o, 4); k.tube([[-q, y2, s * q], [q, y2, s * q]], 0.04, o, 4); } }
    k.tube([[0, 7.8, 0], [0, 9.4, 0]], 0.06, o).ball(0.2, { at: [0, 9.5, 0], ...neon }, 10);
    // Radio waves to both sides
    for (const s of [-1, 1]) for (const [r, t] of [[0.95, 0.09], [1.65, 0.085], [2.4, 0.08]]) k.tube(Array.from({ length: 13 }, (_, i) => { const a = (i / 12 - 0.5) * 1.5; return [s * Math.cos(a) * r, 9 + Math.sin(a) * r, 0]; }), t, neon);
    return k.done();
  },
  "x.shapes": () => {
    const k = new Kit(), neon = { mat: "neon", color: EMBLEM }, cool = { mat: "neon", color: NEON.turquoise }, line = (pts, o) => { for (let i = 0; i < pts.length; i++) k.tube([pts[i], pts[(i + 1) % pts.length]], 0.1, o).ball(0.1, { at: pts[i], ...o }, 8); };
    // Square, circle and triangle side by side at different heights
    k.lathe([[2.6, -0.6], [2.5, 0.35], [2.2, 0.5], [0, 0.5]], 18, { color: "#243a78" }); for (const [x, y] of [[-2, 1.7], [0, 4.6], [2, 2.6]]) k.tube([[x * 0.8, 0.4, 0], [x, y, 0]], 0.09, { color: "#e9e4ff", mat: "gloss" });
    line([[-3.2, 1.7, 0], [-0.8, 1.7, 0], [-0.8, 4.1, 0], [-3.2, 4.1, 0]], cool); line([[0.75, 2.6, 0.2], [3.45, 2.6, 0.2], [2.1, 5, 0.2]], neon);
    k.tube(Array.from({ length: 41 }, (_, i) => { const a = i / 40 * Math.PI * 2; return [Math.sin(a) * 1.4, 6 + Math.cos(a) * 1.4, 0.1]; }), 0.1, neon);
    return k.done();
  },
  "x.disco": () => new Kit().lathe(Array.from({ length: 11 }, (_, i) => { const a = -Math.PI / 2 + i / 10 * Math.PI; return [Math.max(0.001, Math.cos(a)) * 0.5, Math.sin(a) * 0.5]; }), 18, { color: "#7f8cc0", mat: "gloss", flat: true }).done(),
  // A ring that stands in the water: the part above it is an arch
  "x.hoop": () => { const k = new Kit(), ring = R => Array.from({ length: 41 }, (_, i) => { const a = i / 40 * Math.PI * 2; return [Math.sin(a) * R, Math.cos(a) * R, 0]; }); k.tube(ring(1), 0.045, { mat: "neon", color: NEON.pink }).tube(ring(0.86), 0.02, { mat: "neon", color: NEON.gold }); return k.done(); },
  "x.arch": () => { const k = new Kit(); k.tube(arc(4.9, 5.6, 30), 0.13, { mat: "neon", color: NEON.turquoise }).tube(arc(4.5, 5.15, 30), 0.06, { mat: "neon", color: NEON.cyan }); return k.done(); },
  "x.archWarm": () => { const k = new Kit(); k.tube(arc(4.9, 5.6, 30), 0.13, { mat: "neon", color: NEON.orange }).tube(arc(4.5, 5.15, 30), 0.06, { mat: "neon", color: NEON.gold }); return k.done(); },
};
