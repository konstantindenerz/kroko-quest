// Kroko on his board: cruising in front of an island, stunts after a right answer, a wobble after a wrong one.
// A stunt moves the whole figure together with the board, so the feet never leave it. The clips only add the arms.
import { clamp, mix, ease } from "./core.js";
import { rgb } from "./palette.js";

const TAU = Math.PI * 2,
  rand = (a, b) => a + Math.random() * (b - a);
const near = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // the same direction within half a turn
/** Speed of a turn in the air: fast in the middle, already upright before the landing. */
const spin = (u) => {
  const k = clamp((u - 0.05) / 0.85);
  return mix(k, k * k * (3 - 2 * k), 0.6);
};

const READY = 0.2,
  LAND = 0.24; // seconds for the run-up and for the landing
/** Height of the jump in body units, time in the air and full turns. The step rises with the streak: 0, 3, 5, 8. */
const STEPS = [
  { h: 0.95, air: 0.78, turns: 1 },
  { h: 1.3, air: 0.86, turns: 1 },
  { h: 1.45, air: 0.92, turns: 2 },
  { h: 1.75, air: 0.8, turns: 2, slow: true },
];
/** Local axes: the nose of the board points along +x, the face looks along +z. */
const STUNTS = {
  backflip: { arms: ["cheer2", 0.36], turn: (a) => ({ z: a }) },
  spin: { arms: ["cheer1", 0.3], turn: (a) => ({ y: a }) },
  roll: { arms: ["cheer2", 0.36], turn: (a) => ({ x: -a }) },
  grab: { grab: true, turn: (a, e, n) => ({ x: -0.62 * e, z: 0.5 * e, y: n > 1 ? a / n : 0 }) },
  hoop: { arms: ["cheer1", 0.3], hoop: true, turn: (a, e, n) => ({ z: 0.3 * e, y: n > 1 ? a / n : 0 }) },
  big: { arms: ["cheer2", 0.36], arc: true, turn: (a, e, n) => ({ z: a, y: a / n }) },
};
const NAMES = Object.keys(STUNTS).filter((n) => n !== "big");

export function createRider(core, scene, trail, hoop) {
  const { kroko } = scene,
    calm = core.reducedMotion,
    NEON = core.P.hue;
  const off = { x: 0, y: 0, z: 0, yaw: 0 },
    last = { x: 0, z: 0 };
  let base = null,
    act = null,
    before = "",
    wet = 0,
    drops = 0,
    still = 1,
    wobble = 0,
    flow = { x: 0, z: 0 };

  /**
   * Place on the water in front of an island. close: seen from near, a little further out so the landmark stays in
   * view.
   */
  const home = (isl, close, face = 0) => {
    const s = isl.s,
      d = (close ? 6.4 : 3.45) * s;
    return {
      isl,
      close,
      x: isl.x + Math.sin(isl.ry) * d,
      y: 0.05 * s,
      z: isl.z + Math.cos(isl.ry) * d,
      s: s * 1.55,
      yaw: close ? face : -0.3 + clamp(-(isl.x - scene.ox) * 0.015, -0.25, 0.25),
    };
  };
  /** He goes on from wherever he is right now; snap puts him there at once. */
  function start(isl, close, { face = 0, snap = false } = {}) {
    const from = { x: kroko.x, y: kroko.y, z: kroko.z, yaw: kroko.yaw };
    act = null;
    base = home(isl, close, face);
    kroko.s = base.s;
    kroko.board(true);
    kroko.play("surf", { fade: 0.2 });
    kroko.pitch = kroko.roll = 0;
    if (snap || calm) {
      Object.assign(off, { x: 0, y: 0, z: 0, yaw: 0 });
      settle(1);
    } else {
      const p = path();
      Object.assign(off, { x: from.x - p.x, y: from.y - p.y, z: from.z - p.z, yaw: near(from.yaw - p.yaw) });
    }
    last.x = from.x;
    last.z = from.z;
    place(0);
  }
  function settle(f) {
    const F = kroko.flip;
    for (const k of ["x", "y", "z"]) F[k] = near(F[k]) * (1 - f);
    kroko.crouch *= 1 - f;
    kroko.grab *= 1 - f;
    if (f === 1) {
      wobble = 0;
      kroko.over(null);
      hoop.hide();
    }
  }

  // On the map he cruises along the shore, beside the board he holds his place and carves gently
  function path() {
    const t = core.time,
      s = base.isl.s,
      k = calm ? 0 : 1;
    if (!base.close) {
      const v = Math.cos(t * 0.6) * k;
      return {
        x: base.x + Math.sin(t * 0.6) * 1.15 * s * k,
        y: base.y + Math.sin(t * 1.9) * 0.03 * s * k,
        z: base.z + (Math.cos(t * 1.2) - 1) * 0.12 * s * k,
        yaw: base.yaw - v * 0.12,
        pitch: Math.sin(t * 0.6) * 0.12 * k,
      };
    }
    const a = k * mix(0.45, 1, still);
    return {
      x: base.x + Math.sin(t * 0.8) * 0.13 * s * a,
      y: base.y + Math.sin(t * 1.7) * 0.035 * s * a,
      z: base.z,
      yaw: base.yaw + Math.sin(t * 0.8 + 0.6) * 0.09 * a,
      pitch: Math.sin(t * 0.8) * 0.09 * a,
    };
  }

  function place(dt) {
    const p = path(),
      q = Math.exp(-dt * 3.4),
      s = base.s;
    for (const k in off) off[k] *= q;
    let x = p.x + off.x,
      y = p.y + off.y,
      z = p.z + off.z,
      roll = 0,
      pitch = p.pitch;
    const yaw = p.yaw + off.yaw;
    if (act) y += tickStunt(dt) * s;
    else if (dt) settle(1 - Math.exp(-dt * 14));
    if (wobble > 0) {
      wobble = Math.max(0, wobble - dt / 1.05);
      const a = wobble * wobble;
      roll = Math.sin(wobble * 17) * 0.34 * a;
      pitch += Math.sin(wobble * 13 + 1) * 0.3 * a;
      y -= 0.05 * s * a;
    }
    Object.assign(kroko, { x, y, z, yaw, roll, pitch });
    // Water: wake and spray behind the tail; close up the water itself runs past him
    const nx = Math.cos(yaw),
      nz = -Math.sin(yaw),
      up = act ? act.y : 0,
      boat = core.boat;
    let dx = nx,
      dz = nz,
      power = 0.62;
    if (!base.close && dt) {
      const vx = (x - last.x) / dt,
        vz = (z - last.z) / dt,
        v = Math.hypot(vx, vz) || 1e-6;
      dx = vx / v;
      dz = vz / v;
      power = clamp(v / (0.7 * base.isl.s)) * 0.75;
    }
    last.x = x;
    last.z = z;
    boat.x = x;
    boat.z = z;
    boat.dx = dx;
    boat.dz = dz;
    wet = up > 0.06 ? Math.max(0, wet - dt * 7) : Math.min(1, wet + dt * 4);
    boat.wake = power * wet;
    core.accent.light.position.set(x + 0.65 * s, 2 * s, z + 2 * s);
    if (!dt || calm) {
      if (calm) trail.reset();
      return;
    }
    const v = (base.close ? 1.5 : 0) * s * (act ? 1.5 : 1);
    flow.x = nx * v;
    flow.z = nz * v;
    core.flow.x += flow.x * dt;
    core.flow.z += flow.z * dt;
    const tail = kroko.at(-0.62, 0.05, 0),
      hot = act && act.step > 0;
    trail.drift(-flow.x * dt, 0, -flow.z * dt);
    trail.color(hot ? (act.step > 1 ? NEON.gold : NEON.second) : NEON.main);
    trail.point(
      tail.x,
      Math.max(0.05 * s, tail.y),
      tail.z,
      hot ? 0.95 : act ? 0.5 : base.close ? 0.3 : 0.45 * power,
      (hot ? 0.13 : 0.1) * s,
    );
    drops += dt * (up > 0.06 ? 0 : power * wet * (still > 0.5 ? 26 : 10) * core.q.sparks);
    for (; drops > 1; drops--)
      core.spark(
        tail.x + rand(-0.1, 0.1) * s,
        0.06 * s,
        tail.z + rand(-0.1, 0.1) * s,
        (-dx * rand(0.5, 1.4) + rand(-0.4, 0.4)) * s,
        rand(0.5, 1.3) * s,
        (-dz * rand(0.5, 1.4) + rand(-0.2, 0.6)) * s,
        [0.62, 0.92, 1],
        rand(0.4, 0.7),
        0.05 * s,
        3.6 * s,
      );
  }

  const fountain = (n, power, colors) =>
    core.burst(n, (i) => {
      const s = kroko.s,
        a = rand(0, TAU),
        r = rand(0.2, 0.75);
      return [
        kroko.x + Math.cos(a) * r * s,
        0.05 * s,
        kroko.z + Math.sin(a) * r * 0.5 * s,
        Math.cos(a) * rand(0.4, 1.7) * s,
        rand(1.6, 3.6) * power * s,
        Math.sin(a) * rand(0.3, 1.2) * s,
        i % 4 ? [0.66, 0.94, 1] : rgb(colors[i % colors.length]),
        rand(0.6, 1.1),
        rand(0.05, 0.1) * s,
        4.6 * s,
      ];
    });

  /** Advances the stunt and returns the height above the water in body units. */
  function tickStunt(dt) {
    const stunt = act,
      plan = stunt.plan,
      flip = kroko.flip;
    let u = (stunt.t - READY) / plan.air;
    stunt.t += dt * (plan.slow && u > 0.38 && u < 0.62 ? 0.5 : 1);
    u = (stunt.t - READY) / plan.air;
    const v = (stunt.t - READY - plan.air) / LAND,
      s = kroko.s;
    stunt.zoom = ease(clamp(stunt.t / (READY + 0.1))) * (1 - ease(clamp(v * 0.9 - 0.1)));
    if (u <= 0) {
      kroko.crouch = 0.26 * ease(stunt.t / READY);
      stunt.y = 0;
      return -0.04 * ease(stunt.t / READY);
    }
    if (!stunt.off) {
      stunt.off = true;
      const c = stunt.step > 1 ? [NEON.gold] : [NEON.main, NEON.second];
      fountain(24 + stunt.step * 16, 1 + stunt.step * 0.16, c);
      core.wave(kroko.x, kroko.z, NEON.cyan, 0.45, 2.6 * s, 1.1);
    }
    if (v < 0) {
      // in the air
      const air = 4 * u * (1 - u),
        e = ease(clamp(Math.min(u, 1 - u) / 0.3)),
        r = stunt.kind.turn(spin(u) * TAU * plan.turns, e, plan.turns);
      flip.x = r.x || 0;
      flip.y = r.y || 0;
      flip.z = r.z || 0;
      kroko.crouch = mix(0.26 * Math.max(0, 1 - u * 9), stunt.kind.grab ? 0.5 : 0.3, e) * (plan.small ? 0.4 : 1);
      kroko.grab = stunt.kind.grab ? e : 0;
      stunt.y = air * stunt.h;
      if (stunt.kind.hoop) hoop.pass(kroko, base.yaw, (u - 0.5) * -5, stunt.step > 1 ? NEON.gold : NEON.pink, e);
      else if (stunt.kind.arc) hoop.arc(kroko, base.yaw, e, NEON.gold);
      if (stunt.step && Math.random() < dt * 60) {
        const p = kroko.at(rand(-0.6, 0.6), 0, 0);
        core.spark(
          p.x,
          p.y,
          p.z,
          rand(-0.6, 0.6) * s,
          rand(-0.6, 0.3) * s,
          rand(-0.3, 0.6) * s,
          rgb(stunt.step > 1 ? NEON.gold : NEON.second),
          rand(0.4, 0.8),
          0.07 * s,
          1.6 * s,
        );
      }
      return stunt.y;
    }
    if (!stunt.down) {
      stunt.down = true;
      flip.x = flip.y = flip.z = 0;
      hoop.hide();
      fountain(plan.small ? 14 : 30 + stunt.step * 14, plan.small ? 0.7 : 1.05, [NEON.main]);
      core.wave(
        kroko.x,
        kroko.z,
        stunt.step > 1 ? NEON.gold : NEON.main,
        plan.small ? 0.4 : 0.75,
        (3.4 + stunt.step) * s,
        1.4,
      );
      if (stunt.step > 2) core.wave(kroko.x, kroko.z, NEON.gold, 0.9, 7 * s, 1.7);
    }
    if (v >= 1) {
      stunt.y = 0;
      act = null;
      kroko.crouch = kroko.grab = 0;
      return 0;
    }
    const k = Math.sin(Math.PI * clamp(v));
    kroko.crouch = 0.3 * k * (plan.small ? 0.5 : 1);
    kroko.grab = 0;
    stunt.y = 0;
    return -0.07 * k;
  }

  return {
    home,
    start,
    get on() {
      return !!base;
    },
    get act() {
      return act;
    },
    get zoom() {
      return act ? act.zoom || 0 : 0;
    },
    get name() {
      return act ? act.name : "";
    },
    tick(dt, lively) {
      if (base) {
        still = mix(still, lively ? 1 : 0, 1 - Math.exp(-dt * 2));
        place(dt);
      } else if (kroko.crouch || kroko.flip.x || kroko.flip.y || kroko.flip.z) settle(1 - Math.exp(-dt * 14));
    },
    /** step: 0 to 3, small: the little hop after a second try. */
    stunt(step, { small = false } = {}) {
      if (!base || calm) return;
      const list = NAMES.filter((n) => n !== before),
        name = small ? "hop" : step > 2 ? "big" : list[Math.floor(Math.random() * list.length)];
      if (!small) before = name;
      const plan = small ? { h: 0.34, air: 0.42, turns: 0, small } : STEPS[step],
        kind = small ? { turn: (a, e) => ({ z: 0.12 * e }) } : STUNTS[name];
      settle(1);
      act = { name, kind, plan, step: small ? 0 : step, t: 0, y: 0, h: plan.h };
      if (kind.arms) kroko.over(kind.arms[0], { from: kind.arms[1], fade: 0.12, to: kind.arms[1] + 1.15 });
    },
    wobble() {
      if (!base || calm) return;
      this.cancel();
      wobble = 1;
      fountain(10, 0.6, [NEON.second]);
    },
    /** Comes down softly at once, for a player who is already going on. */
    cancel() {
      if (!act) return;
      off.y += act.y * kroko.s;
      act = null;
      hoop.hide();
      kroko.over(null);
    },
    stop() {
      if (act) this.cancel();
      base = null;
    },
    reset() {
      act = base = null;
      settle(1);
    },
  };
}
