// The worlds as glowing archipelagos on the open sea. They stand on a ring that turns the chosen one to the front.
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { clamp, mix } from "./core.js";
import { MODEL } from "./layout.js";
import { rgb } from "./palette.js";

const REST = ["island.a", "island.c", "island.b", "island.d"],
  TURN = Math.PI * 2;
// where the camera stands during the match cut, in island sizes from the landmark
const CUT = { y: 6.4, z: 13.6 };

export function createWorlds(core, scene, fx) {
  const { props, rig, P: palette } = core,
    { kroko } = scene,
    calm = core.reducedMotion;
  let list = [],
    angle = 0,
    goal = 0,
    step = 1,
    radius = 30,
    clock = 0;
  const pools = Array.from({ length: 8 }, () => core.shape("flat", 6, palette.hue.turquoise)),
    beams = [0, 1].map(() => {
      const b = core.shape("quad", 0, "#fff0c8");
      b.fx.optional = true;
      return b;
    });

  // Local places: [prop, x, z, size, turn]
  const plan = (w) => {
    if (w.soon)
      return [
        ["x.ghost.d", 0, 0, 1.35, 0.3],
        ["x.ghost.b", -5, -2.6, 0.85, 0.5],
        ["x.ghost.a", 4.8, -2.4, 0.8, -0.5],
      ];
    const main = MODEL[w.theme.landmark],
      more = REST.filter((n) => n !== main),
      side = w.theme.layout === "arc" ? -1 : 1;
    return [
      [main, 0, 0, 1.5, 0],
      [more[0], -5.4 * side, -2.4, 0.78, 0.45 * side],
      [more[1], 5.6 * side, -1.6, 0.74, -0.45 * side],
      [w.emblem, -2.9 * side, -5.4, 0.92, 0],
      ["palm.a", 4.1 * side, 3, 0.85, 1],
      ["x.sand", 4.1 * side, 3, 1, 0],
      ["flamingo.a", -3.9 * side, 3.4, 0.95, 0.8],
      ["flamingo.b", -4.9 * side, 2.8, 0.95, -0.7],
      ["boat", 7.4 * side, 3.4, 0.62, 1.3],
    ];
  };

  function build(worlds, current) {
    props.clear();
    core.glints = [];
    scene.sway = [];
    list = worlds;
    step = TURN / Math.max(4, worlds.length);
    radius = Math.max(30, (17 / Math.sin(step / 2)) * 0.72);
    clock = 0;
    for (const w of list) {
      w.parts = plan(w).map(([name, x, z, s, ry]) => ({
        o: props.put(name, { s }),
        x,
        z,
        ry,
        float: name === "boat" || name.startsWith("flamingo"),
      }));
      const hue = w.soon ? palette.hue.cyan : palette.hue[w.theme.neon[1]];
      w.light = hue;
      w.glint = { x: 0, y: 1.4, z: 0, c: hue, p: 0, size: 3.4, live: true };
      core.glints.push(w.glint);
      if (w.done) w.cup = props.put("trophy", { s: 0.9 });
    }
    // Every emblem shines in the colour of its world here; on a map it follows the look
    for (const w of list)
      if (!w.soon)
        for (const m of props.meshes(w.emblem))
          if (m.tube && (m.tube.key === "second" || m.tube.lent)) {
            core.setTubeColor(m.tube, w.light);
            m.tube.lent = true;
          }
    core.skyline(-420, 4.4, 0, 5);
    goal = angle = Math.max(
      0,
      list.findIndex((w) => w.id === current),
    );
    arrange(0);
  }
  const chosen = () => list[((Math.round(goal) % list.length) + list.length) % list.length];
  // The shortest way around the ring; empty places are skipped over
  function turn(id) {
    const i = list.findIndex((w) => w.id === id),
      n = Math.round(TURN / step);
    if (i < 0) return;
    let d = (i - goal) % n;
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    goal += d;
    if (calm) angle = goal;
  }

  function arrange(dt) {
    const t = core.time,
      motion = calm ? 0 : 1;
    clock += dt;
    angle = calm ? goal : mix(angle, goal, 1 - Math.exp(-dt * 4.2));
    list.forEach((w, i) => {
      const a = (i - angle) * step,
        front = Math.cos(a),
        x = Math.sin(a) * radius,
        z = (front - 1) * radius,
        near = clamp((front - 0.55) / 0.45),
        spin = a * 0.55 + (near > 0.9 ? Math.sin(clock * 0.3) * 0.16 * motion : 0),
        c = Math.cos(spin),
        n = Math.sin(spin);
      Object.assign(w, { x, z, front, near, spin });
      for (const p of w.parts) {
        Object.assign(p.o, {
          x: x + p.x * c + p.z * n,
          z: z - p.x * n + p.z * c,
          ry: p.ry + spin,
          y: p.float ? Math.sin(t + p.x) * 0.06 * motion : p.o.b.name === "palm.a" ? 0 : 0,
        });
        props.set(p.o);
        if (p.o.b.kids.length) props.turn(p.o, 0);
      }
      if (w.cup) {
        Object.assign(w.cup, {
          x: x + (1.9 * c + 3.2 * n),
          z: z - 1.9 * n + 3.2 * c,
          y: 0.75 + Math.sin(t * 1.4) * 0.08 * motion,
          ry: t * 0.7 * motion,
        });
        props.set(w.cup);
      }
      Object.assign(w.glint, { x: x + 2.5 * n, z: z + 4, p: w.soon ? 0.12 : 0.45 + 0.5 * near });
      const g = pools[i % 8];
      g.position.set(x, 0.03, z);
      g.scaling.setAll(10.5);
      g.fx.c = w.light;
      g.fx.a = (w.soon ? 0.12 : 0.3 + 0.28 * near + 0.05 * Math.sin(t * 1.6) * motion) * core.boot;
    });
    const w = chosen(),
      k = w.near;
    core.grid = 0.3;
    core.shallows = w.soon
      ? []
      : w.parts
          .filter((p) => p.o.b.name.startsWith("island"))
          .map((p) => ({ x: p.o.x, z: p.o.z, r: 3.15 * p.o.s, p: 0.9 * k }));
    for (const b of beams) b.fx.a = 0;
    if (!w.soon && w.theme.landmark === "lighthouse")
      beams.forEach((b, i) => {
        const y = 1.5 * 4.62;
        b.position.set(w.x, y, w.z);
        b.rotation.set(0, 0, ((i ? 1 : -1) * Math.PI) / 2 + Math.sin(t * 0.5) * 0.22 * motion);
        b.scaling.set(1.7, 16, 1);
        b.fx.a = 0.3 * k;
      });
    kroko.visible(!w.soon);
    const c = Math.cos(w.spin),
      n = Math.sin(w.spin);
    Object.assign(kroko, {
      x: w.x + 0.6 * c + 2.5 * n,
      z: w.z - 0.6 * n + 2.5 * c,
      y: 0.75,
      s: 1.5 * 1.35,
      yaw: w.spin * 0.6,
      roll: 0,
      pitch: 0,
    });
    core.accent.light.position.set(w.x + 2, 6, w.z + 9);
    core.accent.color = w.light;
    core.accent.power = 0.55;
  }

  // The chosen archipelago fills the space between head-up display and controls
  function pose(inset = {}) {
    const W = core.W,
      H = core.H,
      top = inset.top || 0,
      low = inset.bottom || 0,
      free = Math.max(160, H - top - low - 60),
      fov = 0.62,
      t = 2 * Math.tan(fov / 2),
      D = Math.max((14.6 * H) / (t * Math.min(W, H * 1.7)), (11.6 * H) / (t * free)),
      el = 0.19,
      at = new Vector3(0, 4.4, 0);
    return {
      eye: new Vector3(0, 4.4 + Math.sin(el) * D, Math.cos(el) * D),
      at,
      fov,
      sx: 0,
      sy: 1 - ((top + free / 2) / H) * 2,
      roll: 0,
    };
  }
  // The same view of a landmark in both scales, so that a cut between them is not seen
  const match = (x, z, s) => ({
    eye: new Vector3(x, CUT.y * s, z + CUT.z * s),
    at: new Vector3(x, 1.2 * s, z),
    fov: 0.7,
    sx: 0,
    sy: 0,
    roll: 0,
  });

  const marks = () =>
    list.map((w) => {
      const p = core.project(w.x, 0, w.z + 5.4),
        c = core.project(w.x, 4, w.z);
      return {
        id: w.id,
        x: Math.round(c.x),
        y: Math.round(p.y),
        near: Math.round(w.near * 100) / 100,
        visible: w.front > 0.05 && p.front,
        chosen: w === chosen(),
      };
    });
  function stop() {
    for (const s of [...pools, ...beams]) s.fx.a = 0;
    kroko.visible(true);
    list = [];
    for (const t of core.tubes)
      if (t.lent) Object.assign(t, { lent: false, key: "second", c: palette.hue.second, p: -1 });
    core.accent.power = 0;
  }
  return {
    build,
    turn,
    tick: arrange,
    pose,
    match,
    marks,
    stop,
    get moving() {
      return Math.abs(angle - goal) > 0.004;
    },
    get chosen() {
      return chosen();
    },
    colour: () => rgb(chosen().light),
  };
}
