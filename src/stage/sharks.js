// Sharks in the background of the map and the islands: two fins draw circles in free water, now and then one
// leaps in front of the sun. They only use places that nothing else needs.
import { clamp, ease, mix } from "./core.js";
import { SWIM } from "./shark.js";
import { rgb } from "./palette.js";

const COUNT = 2,
  REST = [24, 42]; // seconds between two leaps
const SPEED = 0.42; // radians per second on the circle

/** Free circles in the picture. rects: [left, top, right, bottom] of everything that has to stay visible. */
export function freeWater({ W, H, top, bottom, rects, want = COUNT, big = 60 }) {
  const list = [],
    out = [];
  for (let i = 1; i < 28; i++)
    for (let j = 0; j <= 18; j++) {
      const x = (i / 28) * W,
        y = mix(top + H * 0.045, bottom, j / 18);
      let d = Math.min(x, W - x, (y - top) * 2 + 14, (bottom - y) * 2);
      // Circles look flat from the camera, so a distance up or down counts more
      for (const [l, t, r, b] of rects)
        d = Math.min(d, Math.hypot(Math.max(l - x, x - r, 0), Math.max(t - y, y - b, 0) * 2));
      if (d > 20) list.push({ x, y, d: Math.min(d, big) });
    }
  while (out.length < want && list.length) {
    // Large and far from the ones already chosen
    let best = null,
      top1 = -1;
    for (const c of list) {
      const apart = Math.min(...out.map((o) => Math.hypot(o.x - c.x, (o.y - c.y) * 2) - o.d - c.d), W);
      const v = apart < 6 ? -1 : c.d * 2 + Math.min(apart, W * 0.4) * 0.35;
      if (v > top1) {
        top1 = v;
        best = c;
      }
    }
    if (!best) break;
    out.push(best);
  }
  return out;
}

export function createSharks(core, NEON) {
  const { rig, props } = core,
    calm = core.reducedMotion,
    rand = (a, b) => a + Math.random() * (b - a);
  let list = [],
    jumper = null,
    jump = null,
    wait = rand(9, 16),
    near = null;

  /** place: picture point to water, spots as in the layout, rects: what stays free. */
  function build({ place, tan, ox, top, bottom, rects }) {
    const big = clamp(core.W * 0.05, 26, 58);
    near = null;
    jump = null;
    list = freeWater({ W: core.W, H: core.H, top, bottom, rects, big }).map((c, i) => {
      const p = place(c.x, c.y),
        px = (2 * tan * core.aspect * p.depth) / core.W,
        r = c.d * 0.75 * px;
      return {
        x: ox + p.x,
        z: p.z,
        r,
        s: clamp(c.d, 30, 46) * px * 0.95,
        ph: i * 2.3,
        dir: i % 2 ? 1 : -1,
        home: null,
        prop: props.put("x.shark", { s: 0.001 }),
      };
    });
    for (const o of list) o.home = { x: o.x, z: o.z, r: o.r, s: o.s };
    jumper = props.put("x.shark", { s: 0.001 });
  }

  /** Beside the island he is at, behind Kroko and clear of the board. */
  function besides({ here, isles, board, figure }) {
    const s = here.s,
      W = core.W,
      H = core.H,
      out = [],
      hit = (r, x, y, d) => r && x > r.x - d && x < r.x + r.width + d && y > r.y - d && y < r.y + r.height + d;
    const found = [];
    for (let i = -9; i <= 9; i++)
      for (let j = 0; j < 7; j++) {
        const x = here.x + i * 1.7 * s,
          z = here.z - (j * 2.6 - 2) * s,
          r = 1.15 * s,
          a = core.project(x - r, 0, z),
          b = core.project(x + r, 0, z),
          c = core.project(x, 0.5 * s, z),
          half = Math.abs(b.x - a.x) / 2;
        if (
          !c.front ||
          c.x < half + 4 ||
          c.x > W - half - 4 ||
          c.y > H - 20 ||
          hit(board, c.x, c.y, half + 8) ||
          hit(figure, c.x, c.y, half * 0.6)
        )
          continue;
        if (
          isles.some(
            (o) =>
              Math.hypot(o.x - x, o.z - z) < 3.4 * o.s + r ||
              (z < o.z && Math.abs(core.project(o.x, 0, o.z).x - c.x) < half + (((3.2 * o.s) / s) * half) / 1.15),
          )
        )
          continue;
        found.push({ x, z, r, s: 0.72 * s, px: half });
      }
    found.sort((a, b) => b.px - a.px);
    for (const c of found)
      if (out.length < 2 && out.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > 3 * s)) out.push(c);
    return out;
  }

  /** The arc in front of the sun. The way starts and ends in the water below it. */
  function overSun() {
    const d = 120,
      e = rig.eye,
      u = core.sun.dir,
      side = Math.tan(rig.fov / 2) * core.aspect * d * 0.62,
      x = e.x + clamp((u.x / -u.z) * d, -side, side),
      high = e.y + Math.tan(Math.asin(clamp(u.y / Math.hypot(u.x, u.y, u.z)))) * d;
    jump = {
      x,
      z: e.z - d,
      w: 10,
      h: Math.max(6, high + 2.4),
      s: 3.3,
      t: 0,
      dur: 2.1,
      dir: Math.random() < 0.5 ? 1 : -1,
    };
  }
  const splash = (x, z, s) =>
    core.burst(16, () => {
      const a = rand(0, 6.28);
      return [
        x,
        0.1,
        z,
        Math.cos(a) * rand(0.6, 1.8) * s,
        rand(1.6, 3.6) * s,
        Math.sin(a) * s,
        [0.7, 0.93, 1],
        rand(0.6, 1),
        0.13 * s,
        5 * s,
      ];
    });

  return {
    build,
    /** One leaps: in front of the sun on the map, from its circle beside an island. */
    leap(close) {
      if (calm || jump || !jumper) return;
      wait = rand(...REST);
      if (!close) return overSun();
      const o = near?.[0];
      if (!o) return overSun();
      jump = { x: o.x, z: o.z, w: 1.5 * o.s, h: 2.6 * o.s, s: o.s * 1.1, t: 0, dur: 1.25, dir: 1 };
    },
    /** sink: 0 on the map, 1 beside an island. still: the camera has arrived. */
    tick(dt, { sink, still, show, scene }) {
      if (!jumper) return;
      const t = calm ? 0 : core.time;
      if (sink < 0.5) near = null;
      else if (!near && still) {
        near = besides(scene());
        list.forEach((o, i) => Object.assign(o, near[i] || { s: 0 }));
      }
      if (!near) for (const o of list) Object.assign(o, o.home);
      const up = show ? (near ? 1 : clamp(1 - sink * 2)) : 0;
      for (const o of list) {
        o.up = mix(o.up ?? 0, up, calm ? 1 : 1 - Math.exp(-dt * 3));
        if (near ? !o.s : o.up < 0.02) {
          o.prop.s = 0.001;
          props.set(o.prop);
          continue;
        }
        const a = o.ph + t * SPEED * o.dir,
          x = o.x + Math.sin(a) * o.r,
          z = o.z + Math.cos(a) * o.r;
        Object.assign(o.prop, {
          x,
          z,
          y: (SWIM - 0.02 + Math.sin(t * 0.7 + o.ph) * 0.07 - (1 - o.up) * 1.5) * o.s,
          s: o.s,
          ry: a + (o.dir * Math.PI) / 2 + Math.sin(t * 4 + o.ph) * 0.09,
          rz: -o.dir * 0.12,
        });
        props.set(o.prop);
        // A thin trail of foam behind the fin
        if (!calm && o.up > 0.8 && Math.random() < dt * 9)
          core.spark(
            x,
            0.04 * o.s,
            z,
            rand(-0.1, 0.1) * o.s,
            0.25 * o.s,
            rand(-0.1, 0.1) * o.s,
            [0.55, 0.85, 1],
            1.1,
            0.07 * o.s,
            0.4 * o.s,
          );
      }
      if (calm) return;
      if (!jump) {
        if (show && still && sink < 0.02 && (wait -= dt) < 0) {
          wait = rand(...REST);
          overSun();
        }
        return;
      }
      const J = jump,
        before = J.t;
      J.t += dt / J.dur;
      const u = J.t,
        x = J.x + (u - 0.5) * 2 * J.w * J.dir;
      if (before === 0 || (before < 0.97 && u >= 0.97)) splash(x, J.z, J.s);
      if (u >= 1 || !show) {
        jump = null;
        jumper.s = 0.001;
        props.set(jumper);
        return;
      }
      // Nose up on the way up, nose down on the way down
      const y = 4 * u * (1 - u) * J.h,
        pitch = Math.atan2(4 * (1 - 2 * u) * J.h, 2 * J.w);
      Object.assign(jumper, {
        x,
        z: J.z,
        y: y - 0.6 * J.s,
        s: J.s * ease(Math.min(u, 1 - u) * 8 + 0.2),
        ry: (J.dir * Math.PI) / 2,
        rx: -pitch,
        rz: 0.12 * J.dir,
      });
      props.set(jumper);
      if (Math.random() < dt * 40) core.spark(x, y, J.z, 0, -0.5 * J.s, 0, rgb(NEON.pink), 0.6, 0.07 * J.s, 1.5 * J.s);
    },
    get leaping() {
      return !!jump;
    },
    get count() {
      return list.length;
    },
    get list() {
      return list;
    },
  };
}
