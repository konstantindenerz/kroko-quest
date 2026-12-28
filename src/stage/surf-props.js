// Props that only the ride needs. They come with it, not with the stage.
import { Kit } from "./geometry.js";
import { NEON } from "./palette.js";

const R = 2;

/** Ring with neon flames, 2 units in radius, one mesh per colour. The flames flicker because the ring turns. */
function fireTemplate() {
  const k = new Kit(),
    v = [],
    t = [],
    n = 22,
    spot = (a, r) => [Math.sin(a) * r, Math.cos(a) * r, 0, 0, 0, 1];
  k.tube(
    Array.from({ length: 29 }, (_, i) => spot((i / 28) * Math.PI * 2, R).slice(0, 3)),
    0.09,
    { mat: "neon", color: NEON.gold },
    4,
  );
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2,
      w = (Math.PI / n) * 1.15,
      long = [0.85, 0.45, 0.65][i % 3],
      q = v.length;
    v.push(spot(a - w, R), spot(a + w, R), spot(a + w * 1.4, R + long * 0.5), spot(a + w * 2.2, R + long));
    t.push([q, q + 1, q + 2], [q, q + 2, q + 3]);
  }
  k.add(v, t, { mat: "neon", color: NEON.orange });
  return k.done();
}

/** Two posts from the water to the ring; the origin is the middle of the ring. */
function standTemplate() {
  const k = new Kit();
  for (const s of [-1, 1])
    k.tube(
      [
        [s * 1.5, -7, 0],
        [s * 1.45, -1.4, 0],
      ],
      0.09,
      { color: "#4a3f86" },
      5,
    );
  return k.done();
}

/** A bolt of lightning, one unit high. */
function boltTemplate() {
  const k = new Kit(),
    o = { mat: "neon", color: NEON.cyan },
    main = [
      [0.05, 1, 0],
      [-0.06, 0.78, 0],
      [0.04, 0.7, 0],
      [-0.1, 0.42, 0],
      [0.02, 0.36, 0],
      [-0.05, 0, 0],
    ];
  k.tube(main, 0.02, o, 3).tube([main[2], [0.14, 0.52, 0], [0.11, 0.44, 0], [0.2, 0.28, 0]], 0.012, o, 3);
  return k.done();
}

/** Flat ring on the water that announces a shark. hop: with an arrow for "jump over it". */
function markTemplate(color, hop) {
  const k = new Kit(),
    o = { mat: "neon", color },
    flat = (pts, close) => {
      const v = [],
        t = [];
      pts.forEach(([a, b]) => v.push([a[0], 0, a[1], 0, 1, 0], [b[0], 0, b[1], 0, 1, 0]));
      const n = pts.length;
      for (let i = 0; i < (close ? n : n - 1); i++) {
        const q = i * 2,
          r = ((i + 1) % n) * 2;
        t.push([q, r, r + 1], [q, r + 1, q + 1]);
      }
      k.add(v, t, o);
    };
  flat(
    Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return [
        [Math.sin(a) * 0.86, Math.cos(a) * 1.25],
        [Math.sin(a) * 0.97, Math.cos(a) * 1.4],
      ];
    }),
    true,
  );
  if (hop)
    for (const z of [-0.35, 0.3])
      flat([
        [
          [-0.42, z + 0.34],
          [-0.42, z + 0.54],
        ],
        [
          [0, z - 0.12],
          [0, z + 0.1],
        ],
        [
          [0.42, z + 0.34],
          [0.42, z + 0.54],
        ],
      ]);
  else
    for (const s of [-1, 1])
      flat([
        [
          [-0.36, s * 0.5 - 0.07],
          [-0.36, s * 0.5 + 0.07],
        ],
        [
          [0.36, -s * 0.5 - 0.07],
          [0.36, -s * 0.5 + 0.07],
        ],
      ]);
  return k.done();
}

/** Finish line: a wide gate of neon with a chequered banner. */
function goalTemplate() {
  const k = new Kit(),
    post = { color: "#e9e4ff" };
  for (const s of [-1, 1])
    k.tube(
      [
        [s * 4.7, -5, 0],
        [s * 4.7, 7.6, 0],
      ],
      0.16,
      post,
      6,
    ).tube(
      [
        [s * 4.4, -5, 0.1],
        [s * 4.4, 7.4, 0.1],
      ],
      0.08,
      { mat: "neon", color: NEON.gold },
      5,
    );
  for (let i = 0; i < 14; i++)
    for (let j = 0; j < 2; j++)
      k.box(0.66, 0.5, 0.1, { at: [-4.29 + i * 0.66, 6.4 + j * 0.5, 0], color: (i + j) % 2 ? "#f6f1ff" : "#1b1446" });
  k.tube(
    [
      [-4.7, 7.6, 0.1],
      [4.7, 7.6, 0.1],
    ],
    0.09,
    { mat: "neon", color: NEON.gold },
    5,
  ).tube(
    [
      [-4.7, 6.22, 0.1],
      [4.7, 6.22, 0.1],
    ],
    0.07,
    { mat: "neon", color: NEON.pink },
    5,
  );
  return k.done();
}

const arc = (w, h, n = 18, y0 = 0) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (Math.PI * i) / n;
    return [-Math.cos(a) * w, y0 + Math.sin(a) * h, 0];
  });

function archTemplate(outer, inner) {
  return new Kit()
    .tube(arc(4.9, 5.6, 30), 0.13, { mat: "neon", color: outer })
    .tube(arc(4.5, 5.15, 30), 0.06, { mat: "neon", color: inner })
    .done();
}

export const SURF_PROPS = {
  "x.arch": () => archTemplate(NEON.turquoise, NEON.cyan),
  "x.archWarm": () => archTemplate(NEON.orange, NEON.gold),
  "x.mark": () => markTemplate(NEON.orange, false),
  "x.markHop": () => markTemplate(NEON.turquoise, true),
  "x.goal": goalTemplate,
  "x.fire": fireTemplate,
  "x.fireStand": standTemplate,
  "x.bolt": boltTemplate,
};
