// Props that only exist in code, and the names of everything that world.glb has to provide.
import { Kit } from "./geometry.js";
import { NEON } from "./palette.js";

export const NAMES = [
  "island.a",
  "island.b",
  "island.c",
  "island.d",
  "island.finale",
  "palm.a",
  "palm.b",
  "flamingo.a",
  "flamingo.b",
  "flamingo.float",
  "skyline",
  "flamingo.neon",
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
];

const arc = (w, h, n = 18, y0 = 0) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (Math.PI * i) / n;
    return [-Math.cos(a) * w, y0 + Math.sin(a) * h, 0];
  });

const EMBLEM = "#fefefe"; // placeholder colour of emblem tubes

// Stage-only props that never come from the file
export const EXTRAS = {
  // Coast road, one unit long
  "x.road": () => {
    const k = new Kit();
    k.box(1, 0.5, 3.4, { at: [0, -0.5, 0], color: "#1a1540" })
      .box(1, 0.24, 0.12, { at: [0, 0, 1.6], color: "#4a3f86" })
      .box(1, 0.05, 0.05, { at: [0, 0.24, 1.6], mat: "neon", color: NEON.turquoise });
    return k.done();
  },
  // Emblems of the worlds, about 9 units high, facing the camera. The colour is replaced by the theme.
  "x.mast": () => {
    const k = new Kit(),
      o = { color: "#e9e4ff", mat: "gloss" },
      neon = { mat: "neon", color: EMBLEM },
      w = (y) => 0.95 * (1 - y / 9.6) + 0.07;
    k.lathe(
      [
        [1.7, -0.6],
        [1.6, 0.35],
        [1.35, 0.5],
        [0, 0.5],
      ],
      18,
      { color: "#4a3f86" },
    );
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      k.tube(
        [
          [a * w(0.4), 0.4, b * w(0.4)],
          [a * w(8), 8, b * w(8)],
        ],
        0.07,
        o,
        5,
      );
    for (let i = 0; i < 6; i++) {
      const y = 0.5 + i * 1.22,
        y2 = y + 1.22,
        r = w(y),
        q = w(y2);
      for (const s of [-1, 1]) {
        k.tube(
          [
            [-r, y, s * r],
            [q, y2, s * q],
          ],
          0.04,
          o,
          4,
        )
          .tube(
            [
              [r, y, s * r],
              [-q, y2, s * q],
            ],
            0.04,
            o,
            4,
          )
          .tube(
            [
              [s * r, y, -r],
              [s * q, y2, q],
            ],
            0.04,
            o,
            4,
          );
        k.tube(
          [
            [-q, y2, s * q],
            [q, y2, s * q],
          ],
          0.04,
          o,
          4,
        );
      }
    }
    k.tube(
      [
        [0, 7.8, 0],
        [0, 9.4, 0],
      ],
      0.06,
      o,
    ).ball(0.2, { at: [0, 9.5, 0], ...neon }, 10);
    // Radio waves to both sides
    for (const s of [-1, 1])
      for (const [r, t] of [
        [0.95, 0.09],
        [1.65, 0.085],
        [2.4, 0.08],
      ])
        k.tube(
          Array.from({ length: 13 }, (_, i) => {
            const a = (i / 12 - 0.5) * 1.5;
            return [s * Math.cos(a) * r, 9 + Math.sin(a) * r, 0];
          }),
          t,
          neon,
        );
    return k.done();
  },
  "x.shapes": () => {
    const k = new Kit(),
      neon = { mat: "neon", color: EMBLEM },
      cool = { mat: "neon", color: NEON.turquoise },
      line = (pts, o) => {
        for (let i = 0; i < pts.length; i++)
          k.tube([pts[i], pts[(i + 1) % pts.length]], 0.1, o).ball(0.1, { at: pts[i], ...o }, 8);
      };
    // Square, circle and triangle side by side at different heights
    k.lathe(
      [
        [2.6, -0.6],
        [2.5, 0.35],
        [2.2, 0.5],
        [0, 0.5],
      ],
      18,
      { color: "#243a78" },
    );
    for (const [x, y] of [
      [-2, 1.7],
      [0, 4.6],
      [2, 2.6],
    ])
      k.tube(
        [
          [x * 0.8, 0.4, 0],
          [x, y, 0],
        ],
        0.09,
        { color: "#e9e4ff", mat: "gloss" },
      );
    line(
      [
        [-3.2, 1.7, 0],
        [-0.8, 1.7, 0],
        [-0.8, 4.1, 0],
        [-3.2, 4.1, 0],
      ],
      cool,
    );
    line(
      [
        [0.75, 2.6, 0.2],
        [3.45, 2.6, 0.2],
        [2.1, 5, 0.2],
      ],
      neon,
    );
    k.tube(
      Array.from({ length: 41 }, (_, i) => {
        const a = (i / 40) * Math.PI * 2;
        return [Math.sin(a) * 1.4, 6 + Math.cos(a) * 1.4, 0.1];
      }),
      0.1,
      neon,
    );
    return k.done();
  },
  "x.disco": () =>
    new Kit()
      .lathe(
        Array.from({ length: 11 }, (_, i) => {
          const a = -Math.PI / 2 + (i / 10) * Math.PI;
          return [Math.max(0.001, Math.cos(a)) * 0.5, Math.sin(a) * 0.5];
        }),
        18,
        { color: "#7f8cc0", mat: "gloss", flat: true },
      )
      .done(),
  // A ring that stands in the water: the part above it is an arch
  "x.hoop": () => {
    const k = new Kit(),
      ring = (R) =>
        Array.from({ length: 41 }, (_, i) => {
          const a = (i / 40) * Math.PI * 2;
          return [Math.sin(a) * R, Math.cos(a) * R, 0];
        });
    k.tube(ring(1), 0.045, { mat: "neon", color: NEON.pink }).tube(ring(0.86), 0.02, { mat: "neon", color: NEON.gold });
    return k.done();
  },
  "x.arch": () => {
    const k = new Kit();
    k.tube(arc(4.9, 5.6, 30), 0.13, { mat: "neon", color: NEON.turquoise }).tube(arc(4.5, 5.15, 30), 0.06, {
      mat: "neon",
      color: NEON.cyan,
    });
    return k.done();
  },
  "x.archWarm": () => {
    const k = new Kit();
    k.tube(arc(4.9, 5.6, 30), 0.13, { mat: "neon", color: NEON.orange }).tube(arc(4.5, 5.15, 30), 0.06, {
      mat: "neon",
      color: NEON.gold,
    });
    return k.done();
  },
};
