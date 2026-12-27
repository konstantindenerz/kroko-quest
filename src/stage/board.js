// The board that carries the HTML: a dark plate with a neon tube around it on two posts. It is rebuilt from the
// rectangle of the HTML element in every changed frame, so both always match, whatever moves or resizes them.
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { clamp, mix } from "./core.js";
import { rgb } from "./palette.js";

const CORNER = 7, RING = 8, N = 4 * CORNER, CUT = 16, OUT = 5; // OUT: the tube runs this many px outside the element

export function createBoard(core) {
  const { rig } = core, count = N * RING, white = n => new Float32Array(n * 4).fill(1);
  const tubeAt = new Float32Array(count * 3), plateAt = new Float32Array((N * 3 + 1) * 3), plateN = new Float32Array((N * 3 + 1) * 3), postAt = new Float32Array(2 * 8 * 3), postN = new Float32Array(2 * 8 * 3);
  const ti = [], pi = [], bi = [];
  for (let i = 0; i < N; i++) for (let k = 0; k < RING; k++) { const a = i * RING + k, b = ((i + 1) % N) * RING + k, c = i * RING + (k + 1) % RING, d = ((i + 1) % N) * RING + (k + 1) % RING; ti.push(a, b, d, a, d, c); }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; pi.push(3 * N, i, j, N + i, 2 * N + i, 2 * N + j, N + i, 2 * N + j, N + j); }
  for (let p = 0; p < 2; p++) for (const f of [[0, 1, 5, 4], [1, 3, 7, 5], [2, 0, 4, 6]]) { const [a, b, c, d] = f.map(v => v + p * 8); bi.push(a, b, c, a, c, d); }
  const paint = (n, hex) => { const c = rgb(hex), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([...c, 1], i * 4); return a; };
  const tube = core.mesh("board.tube", { positions: tubeAt, indices: ti, colors: white(count), normals: new Float32Array(count * 3), dynamic: true }); const neon = core.neonMaterial(tube, rgb(core.P.hue.turquoise)); neon.delay = 0; neon.own = true;
  const plate = core.mesh("board.plate", { positions: plateAt, normals: plateN, indices: pi, colors: paint(N * 3 + 1, "#1a1449"), dynamic: true }); plate.material = core.material("gloss", { double: true });
  const post = core.mesh("board.post", { positions: postAt, normals: postN, indices: bi, colors: paint(16, "#4b3f8c"), dynamic: true }); post.material = core.material("gloss", { double: true });
  const meshes = [plate, post, tube]; for (const m of meshes) { m.renderingGroupId = 1; m.isVisible = false; }
  const feet = [0, 1].map(() => core.shape("flat", 1, core.P.hue.turquoise));

  let source = null, seen = "", tone = rgb(core.P.hue.turquoise), now = tone.slice(), gain = 1, unit = 0, line = [];
  const F = new Vector3(), v = new Vector3(), glints = [0, 1, 2].map(() => ({ x: 0, y: 0, z: 0, c: now, p: 0, size: 1, live: true }));
  core.boardGlints = glints;

  // Outline with cut corners in px, clockwise, `grow` px outside the rectangle; returns [x, y, outward x, outward y]
  function outline(r, grow) {
    const rad = Math.min(CUT, r.width / 2, r.height / 2) + grow, out = [];
    [[r.x + r.width, r.y, -90], [r.x + r.width, r.y + r.height, 0], [r.x, r.y + r.height, 90], [r.x, r.y, 180]].forEach(([x, y, from], q) => {
      const cx = x + (q < 2 ? -1 : 1) * (rad - grow), cy = y + (q === 0 || q === 3 ? 1 : -1) * (rad - grow);
      for (let k = 0; k < CORNER; k++) { const a = from * Math.PI / 180, u = k / (CORNER - 1), ax = Math.cos(a) * (1 - u) - Math.sin(a) * u, ay = Math.sin(a) * (1 - u) + Math.cos(a) * u; out.push([cx + ax * rad, cy + ay * rad, ax, ay]); }
    });
    return out;
  }

  function place(r) {
    const R = core.right, U = core.up, W = core.W, H = core.H, t = Math.tan(rig.fov / 2), e = rig.eye;
    Vector3.CrossToRef(U, R, F);
    const at = (px, py, d, out = v) => { const x = ((px / W * 2 - 1) - rig.shiftX) * t * core.aspect * d, y = ((1 - py / H * 2) - rig.shiftY) * t * d; return out.set(e.x + F.x * d + R.x * x + U.x * y, e.y + F.y * d + R.y * x + U.y * y, e.z + F.z * d + R.z * x + U.z * y); };
    // Distance at which the lower edge floats a little above the water
    const slope = F.y + U.y * ((1 - (r.y + r.height) / H * 2) - rig.shiftY) * t, lift = Math.max(0.08 * r.height, 26) * 2 * t / H, d = clamp(lift - slope > 0.03 ? e.y / (lift - slope) : 60, 1.5, 60); unit = 2 * t * d / H; line = outline(r, OUT);
    const w = 3.4 * unit;
    line.forEach(([x, y, ax, ay], i) => {
      at(x, y, d); const px = v.x, py = v.y, pz = v.z;
      for (let k = 0; k < RING; k++) { const a = k / RING * 6.2832, o = Math.cos(a) * w, f = Math.sin(a) * w - 2 * unit, sx = ax * o, sy = -ay * o; tubeAt.set([px + R.x * sx + U.x * sy + F.x * f, py + R.y * sx + U.y * sy + F.y * f, pz + R.z * sx + U.z * sy + F.z * f], (i * RING + k) * 3); }
      const thick = 16 * unit, nx = R.x * ax - U.x * ay, ny = R.y * ax - U.y * ay, nz = R.z * ax - U.z * ay;
      for (const [row, dx, n] of [[0, 0, [-F.x, -F.y, -F.z]], [1, 0, [nx, ny, nz]], [2, thick, [nx, ny, nz]]]) { plateAt.set([px + F.x * dx, py + F.y * dx, pz + F.z * dx], (row * N + i) * 3); plateN.set(n, (row * N + i) * 3); }
    });
    at(r.x + r.width / 2, r.y + r.height / 2, d); plateAt.set([v.x, v.y, v.z], 9 * N); plateN.set([-F.x, -F.y, -F.z], 9 * N);
    [0.16, 0.84].forEach((s, p) => {
      at(r.x + r.width * s, r.y + r.height, d); const half = 7 * unit, x = v.x + F.x * half, y = v.y, z = v.z + F.z * half;
      for (let c = 0; c < 8; c++) { const side = c % 2 ? half : -half, back = c % 4 > 1 ? 1 : 0; postAt.set([x + R.x * side + F.x * back * 2 * half, c < 4 ? y : -0.6, z + R.z * side + F.z * back * 2 * half], (p * 8 + c) * 3); postN.set([-F.x * 0.7 + R.x * Math.sign(side) * 0.7, 0.1, -F.z * 0.7 + R.z * Math.sign(side) * 0.7], (p * 8 + c) * 3); }
      feet[p].position.set(x, 0.05, z); feet[p].scaling.setAll(46 * unit);
      Object.assign(glints[p], { x, y: Math.max(0.1, y * 0.6), z, size: 26 * unit });
    });
    at(r.x + r.width / 2, r.y + r.height, d); Object.assign(glints[2], { x: v.x, y: Math.max(0.1, v.y), z: v.z, size: 60 * unit });
    tube.updateVerticesData("position", tubeAt); plate.updateVerticesData("position", plateAt); plate.updateVerticesData("normal", plateN); post.updateVerticesData("position", postAt); post.updateVerticesData("normal", postN);
  }

  return {
    /** The tube throws sparks and the water below the board answers with a ring. */
    burst(color, power = 1) {
      if (!tube.isVisible || !line.length) return; const c = rgb(color), R = core.right, U = core.up, white = [1, 0.95, 0.85], n = Math.round(60 + 50 * power);
      core.burst(n, i => {
        const a = Math.floor(Math.random() * N), b = (a + 1) % N, f = Math.random(), P = k => mix(tubeAt[a * RING * 3 + k], tubeAt[b * RING * 3 + k], f), [, , ox, oy] = line[f < 0.5 ? a : b], out = (40 + Math.random() ** 2 * 260 * (0.7 + 0.3 * power)) * unit, side = (Math.random() - 0.5) * 120 * unit, up = 70 * unit, vx = ox * out - oy * side, vy = -oy * out + ox * side + up;
        return [P(0), P(1), P(2), R.x * vx + U.x * vy, R.y * vx + U.y * vy, R.z * vx + U.z * vy, i % 4 ? c : white, 0.7 + Math.random() * 0.7, (4 + Math.random() * 5) * unit, 260 * unit, 0.9];
      });
      const [p, q] = glints; core.wave((p.x + q.x) / 2, (p.z + q.z) / 2 - 20 * unit, color, 0.55 + 0.2 * power, 420 * unit, 1.5);
    },
    set(get) { source = get; seen = ""; },
    tone(c) { tone = rgb(c); }, // an array is used live and follows the look
    // True while the rectangle moves. Cheap enough to be asked in every frame.
    moved() { const r = source && source(), k = r ? `${r.x},${r.y},${r.width},${r.height}` : ""; const yes = k !== seen; seen = k; return yes; },
    update(dt, beat) {
      const r = source && source(), on = !!r && r.width > 40 && r.height > 20; for (const m of meshes) m.isVisible = on;
      if (!on) { feet[0].fx.a = feet[1].fx.a = 0; for (const g of glints) g.p = 0; return; }
      const f = core.reducedMotion ? 1 : clamp(dt * 9); now = now.map((c, i) => mix(c, tone[i], f)); core.setTubeColor(neon, now);
      gain = 0.95 + 0.32 * beat; neon.gain = gain; const open = r.opacity ?? 1;
      for (const g of glints) { g.c = now; g.p = (0.42 + 0.5 * beat) * open; } for (const o of feet) { o.fx.c = now; o.fx.a = (0.34 + 0.4 * beat) * open; }
      core.aim(); place(r);
    },
  };
}
