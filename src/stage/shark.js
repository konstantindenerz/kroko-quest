// The shark: a relaxed one with neon shades and a grin. Built in code, about 2.7 units long, nose towards +Z.
// The origin lies in the middle of the body, so y = SWIM lets only the back, the fin and the tip of the tail look out.
import { Kit } from "./geometry.js";
import { NEON } from "./palette.js";

export const SWIM = -0.44; // height while it swims at the surface
const BACK = [0.33, 0.4, 0.86],
  BELLY = [0.93, 0.9, 1],
  FIN = "#4656c8",
  LENS = "#140c33",
  MOUTH = "#2a1f5c";

// Cross sections from the tail to the nose: z, half width, half height, height of the middle
const HULL = [
  [-1.24, 0.045, 0.08, 0.09],
  [-0.95, 0.12, 0.14, 0.06],
  [-0.55, 0.24, 0.27, 0.02],
  [-0.05, 0.38, 0.41, 0],
  [0.4, 0.42, 0.44, 0],
  [0.8, 0.38, 0.38, 0.01],
  [1.08, 0.28, 0.27, 0.02],
  [1.26, 0.13, 0.13, 0.03],
];
const SEG = 12;

/** The body with a dark back and a bright belly, which meet in a clean line. */
function hull(k) {
  const p = k.part("gloss", "#ffffff"),
    put = (x, y, z, n, c) => {
      p.positions.push(x, y, z);
      const l = Math.hypot(...n) || 1;
      p.normals.push(n[0] / l, n[1] / l, n[2] / l);
      p.colors.push(...c, 1);
      return p.positions.length / 3 - 1;
    };
  const ring = (i, a) => {
    const [z, w, h, y] = HULL[i],
      c = Math.cos(a),
      s = Math.sin(a),
      [z0, w0] = HULL[Math.max(0, i - 1)],
      [z1, w1] = HULL[Math.min(HULL.length - 1, i + 1)];
    return { x: c * w, y: y + s * h, z, n: [(c / w) * 0.4, (s / h) * 0.4, -(w1 - w0) / (z1 - z0)] };
  };
  for (let i = 0; i < HULL.length - 1; i++)
    for (let j = 0; j < SEG; j++) {
      const a = (j / SEG) * Math.PI * 2,
        b = ((j + 1) / SEG) * Math.PI * 2,
        c = Math.sin((a + b) / 2) < -0.2 ? BELLY : BACK;
      const q = [ring(i, a), ring(i, b), ring(i + 1, b), ring(i + 1, a)].map((v) => put(v.x, v.y, v.z, v.n, c));
      p.indices.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  for (const [i, s] of [
    [0, -1],
    [HULL.length - 1, 1],
  ]) {
    const [z, , , y] = HULL[i],
      m = put(0, y, z + s * 0.05, [0, 0, s], BACK),
      r = Array.from({ length: SEG + 1 }, (_, j) => {
        const v = ring(i, (j / SEG) * Math.PI * 2);
        return put(v.x, v.y, v.z, [v.n[0], v.n[1], s * 2], BACK);
      });
    for (let j = 0; j < SEG; j++) p.indices.push(m, r[j + (s > 0 ? 0 : 1)], r[j + (s > 0 ? 1 : 0)]);
  }
}

/** A fin: a flat cushion around a point in its middle. rim: [x, y, z] in order, up: direction of its thickness. */
function fin(k, rim, mid, up, color, mat = "gloss") {
  for (const s of [1, -1]) {
    const v = [
        [...mid.map((m, i) => m + up[i] * s), ...up.map((u) => u * s)],
        ...rim.map((r) => [...r, ...up.map((u) => u * s)]),
      ],
      t = [];
    for (let i = 1; i <= rim.length; i++) {
      const j = (i % rim.length) + 1,
        [A, B, C] = [v[0], v[i], v[j]],
        u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]],
        w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]],
        n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      t.push(n[0] * A[3] + n[1] * A[4] + n[2] * A[5] > 0 ? [0, i, j] : [0, j, i]);
    }
    k.add(v, t, { color, mat });
  }
}

export function sharkTemplate() {
  const k = new Kit(),
    pink = { mat: "neon", color: NEON.pink },
    cyan = { mat: "neon", color: NEON.turquoise };
  hull(k);
  // Back fin with a neon edge, tail, side fins
  const edge = [
    [0, 0.36, 0.5],
    [0, 0.68, 0.3],
    [0, 0.98, 0.06],
    [0, 1.16, -0.2],
  ];
  fin(
    k,
    [...edge, [0, 1.08, -0.3], [0, 0.82, -0.24], [0, 0.58, -0.27], [0, 0.32, -0.42]],
    [0, 0.6, 0],
    [0.07, 0, 0],
    FIN,
  );
  k.tube(edge, 0.035, pink, 4);
  const tail = [
    [0, 0.08, -1.08],
    [0, 0.42, -1.4],
    [0, 0.78, -1.72],
  ];
  fin(
    k,
    [
      ...tail,
      [0, 0.62, -1.76],
      [0, 0.3, -1.6],
      [0, 0.08, -1.5],
      [0, -0.16, -1.58],
      [0, -0.38, -1.64],
      [0, -0.3, -1.44],
      [0, 0, -1.14],
    ],
    [0, 0.09, -1.34],
    [0.05, 0, 0],
    FIN,
  );
  k.tube(tail, 0.03, pink, 4);
  for (const s of [-1, 1]) {
    fin(
      k,
      [
        [s * 0.34, -0.12, 0.42],
        [s * 0.74, -0.24, 0.16],
        [s * 1.02, -0.36, -0.14],
        [s * 0.96, -0.36, -0.24],
        [s * 0.6, -0.24, -0.1],
        [s * 0.34, -0.14, -0.06],
      ],
      [s * 0.56, -0.2, 0.1],
      [0, 0.045, 0],
      FIN,
    );
    // Gills as three short lines of light
    for (let i = 0; i < 3; i++) {
      const z = 0.36 - i * 0.13,
        w = 0.425 - i * 0.012;
      k.tube(
        [
          [s * w * 0.93, 0.2, z],
          [s * w * 1.02, 0.02, z - 0.03],
          [s * w * 0.97, -0.13, z],
        ],
        0.017,
        cyan,
        3,
      );
    }
  }
  // Wrap-around shades: a dark band with a neon frame above it
  const wrap = (y, out, n = 10) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n - 0.5) * 2.5;
      return [Math.sin(a) * (0.45 + out), y + Math.abs(Math.sin(a)) * 0.05, 0.5 + Math.cos(a) * (0.66 + out)];
    });
  const lo = wrap(0.1, 0.0),
    hi = wrap(0.42, -0.05),
    v = [],
    t = [];
  for (let i = 0; i <= 10; i++) {
    const n = [Math.sin((i / 10 - 0.5) * 2.5), 0.25, Math.cos((i / 10 - 0.5) * 2.5)];
    v.push([...lo[i], ...n], [...hi[i], ...n]);
    if (i < 10) t.push([i * 2, i * 2 + 2, i * 2 + 3], [i * 2, i * 2 + 3, i * 2 + 1]);
  }
  k.add(v, t, { color: LENS, mat: "gloss" });
  k.tube(wrap(0.43, -0.04, 8), 0.034, pink, 4);
  k.tube(wrap(0.1, 0.01, 8), 0.02, pink, 4);
  // A lopsided grin
  k.tube(
    Array.from({ length: 8 }, (_, i) => {
      const u = (i / 7) * 2 - 1;
      return [u * 0.3, -0.15 + u * u * 0.15 + u * 0.03, 1.25 - u * u * 0.24];
    }),
    0.026,
    { color: MOUTH, mat: "gloss" },
    4,
  );
  return k.done();
}
