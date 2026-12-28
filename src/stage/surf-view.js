// Draws a ride from surf-sim.js: camera, course, light arches, trail, hit feedback.
import { createSurf, KINDS, LANE, SECONDS } from "./surf-sim.js";
import { SWIM } from "./shark.js";
import { clamp, mix, ease } from "./core.js";
import { rgb } from "./palette.js";

const NAME = { buoy: "buoy", crate: "crate", coin: "coin" };
const ARCH_GAP = 85,
  SIDE_GAP = 13;
export const SURF_LOOKS = ["sunset", "evening", "storm"]; // one mood per stage
const PARTY = 2.3,
  SOON = 2.7; // seconds of the finish celebration, how early a mark announces a shark

export function startSurf(
  core,
  kroko,
  trail,
  { lines, halo },
  { seconds = SECONDS, seed, stage = 1, onScore, onEnd, onEvent, onTime } = {},
) {
  const { rig, props } = core,
    NEON = core.P.hue,
    calm = core.reducedMotion;
  const sim = createSurf({ seconds, stage, seed: seed ?? (Math.random() * 1e9) >>> 0 }),
    ride = sim.state;
  let paused = false,
    shown = -1,
    kick = 0,
    lean = 0,
    camX = 0,
    dip = 0,
    ended = 0,
    reported = false,
    warp = 1,
    land = 0,
    spin = 0,
    sprayAt = 0,
    glintAt = 0,
    trick = 0,
    tricks = 0,
    hop = 0,
    wobble = 0,
    gate = 0,
    left = -1,
    fireAt = 0,
    boltAt = 2.5,
    bolt = null;
  const flying = []; // obstacles knocked away after a hit
  const glow = [
    { c: rgb(NEON.turquoise) },
    { c: rgb(NEON.orange) },
    { c: rgb(NEON.turquoise) },
    { c: rgb(NEON.gold) },
  ].map((g) => ({ x: 0, y: 5, z: 0, p: 0, size: 2.4, live: true, ...g }));
  const flash = { x: 0, y: 30, z: -380, c: rgb(NEON.cyan), p: 0, size: 60, live: true };
  core.glints = stage > 2 ? [...glow, flash] : glow;
  kroko.play("surf", { fade: 0.2 });
  kroko.board(true);
  kroko.s = 1;
  kroko.speed = calm ? 0.7 : 1;
  trail.reset();

  const report = () => {
    if (reported) return;
    reported = true;
    onEnd && onEnd({ score: ride.score, coins: ride.coins, reason: ride.over });
  };
  function events(list) {
    for (const e of list) {
      if (e.type === "hit") {
        kick = calm ? 0 : 0.8;
        dip = 0.5;
        wobble = calm ? 0 : 1;
        const o = ride.objs.find((o) => o.id === e.id);
        if (o?.act) flying.push({ kind: "shark", x: o.x, y: 0, s: o.s, side: o.x >= ride.x ? 1 : -1, t: 0 });
        else if (o)
          flying.push({
            kind: o.kind,
            x: o.x,
            y: 0,
            s: o.s,
            vx: (o.x >= ride.x ? 1 : -1) * (3 + Math.random() * 3),
            vy: 7,
            r: 0,
            t: 0,
          });
        core.burst(22, () => [
          ride.x,
          0.6,
          -0.6,
          (Math.random() - 0.5) * 8,
          2 + Math.random() * 5,
          Math.random() * 6,
          [0.6, 0.9, 1],
          0.7,
          0.22,
          12,
          0.3,
        ]);
        if (!ride.over) kroko.over("wrong", { speed: 1.5, fade: 0.1 }); // he only wobbles, feet and shades stay on
      } else if (e.type === "coin") {
        core.burst(12, () => [
          ride.x,
          ride.y + 1,
          0,
          (Math.random() - 0.5) * 8,
          1 + Math.random() * 5,
          2 + Math.random() * 4,
          rgb(NEON.gold),
          0.5,
          0.07,
          7,
        ]);
        if (ride.coins % 2) core.wave(ride.x, -0.5, NEON.gold, 0.35, 8, 0.8);
      } else if (e.type === "jump" || e.type === "ramp") {
        spin = e.type === "ramp" && !calm ? 1 : 0;
        trick = calm ? 0 : 1 + (tricks++ % 3);
        core.wave(ride.x, 0.4, NEON.turquoise, 0.5, 6, 0.9);
        core.burst(14, () => [
          ride.x,
          0.2,
          0.4,
          (Math.random() - 0.5) * 5,
          2 + Math.random() * 3,
          5,
          [0.55, 0.95, 1],
          0.5,
          0.18,
          10,
        ]);
        if (e.type === "ramp") core.wave(ride.x, -3, NEON.orange, 0.5, 14, 0.8);
      } else if (e.type === "ring") {
        core.wave(ride.x, 0, NEON.gold, 0.9, 15, 1.2);
        core.burst(calm ? 14 : 44, (i) => {
          const a = i * 2.4,
            r = 1.6;
          return [
            e.x + Math.sin(a) * r,
            e.y + 1 + Math.cos(a) * r,
            -0.4,
            Math.sin(a) * (2 + Math.random() * 5),
            Math.cos(a) * 4 + 2,
            ride.v * 0.3 * Math.random(),
            rgb(i % 3 ? NEON.orange : NEON.gold),
            0.8,
            0.14,
            8,
          ];
        });
      } else if (e.type === "rim") {
        wobble = calm ? 0 : 0.8;
        core.burst(10, () => [
          ride.x,
          ride.y + 1.4,
          0,
          (Math.random() - 0.5) * 5,
          Math.random() * 3,
          3,
          rgb(NEON.orange),
          0.5,
          0.1,
          8,
        ]);
      } else if (e.type === "land") {
        land = calm ? 0 : e.big ? 1 : 0.55;
        core.wave(ride.x, 0, e.big ? NEON.orange : NEON.turquoise, e.big ? 0.9 : 0.55, e.big ? 13 : 9, 1.1);
        core.burst(e.big ? 26 : 14, () => [
          ride.x,
          0.15,
          0,
          (Math.random() - 0.5) * 9,
          1.5 + Math.random() * 3.5,
          4 + Math.random() * 4,
          [0.6, 0.95, 1],
          0.6,
          0.2,
          10,
        ]);
      } else if (e.type === "end") {
        ended = 0.0001;
        if (e.reason === "goal") {
          kroko.over("cheer2");
          fireAt = 0;
          for (const c of [NEON.gold, NEON.turquoise]) core.wave(ride.x, 0, c, 0.9, c === NEON.gold ? 14 : 9, 1.6);
        } else kroko.over("wrong");
        if (e.reason === "stop") report();
      }
      onEvent && onEvent({ ...e, lives: ride.lives, score: ride.score });
    }
  }

  function draw(dt) {
    const travelled = ride.s,
      portrait = core.aspect < 1;
    core.scroll = travelled;
    // Camera: follows sideways with a delay, dips on landing, leans into turns
    camX += (ride.x * 0.62 - camX) * Math.min(1, dt * 7);
    lean += (clamp(-ride.vx / 14, -1, 1) - lean) * Math.min(1, dt * 12);
    kick = Math.max(0, kick - dt * 2.6);
    land = Math.max(0, land - dt * 3.5);
    dip = Math.max(0, dip - dt);
    const quick = clamp((ride.v - 13) / 10),
      up = ride.y * 0.3;
    rig.fov = (portrait ? 1.12 : 0.86) + (calm ? 0 : quick * 0.2 + (ride.big ? 0.07 : 0));
    rig.shake = kick;
    rig.shiftX = 0;
    rig.shiftY = portrait ? -0.06 : 0;
    rig.roll = calm ? 0 : lean * 0.028;
    rig.eye.set(camX, 5.3 + up - land * 0.35, portrait ? 8.6 : 7.4);
    rig.at.set(mix(camX, ride.x, 0.35), 0.7 + up * 0.8, -7);

    props.clear();
    // Nothing that belongs to the water moves apart from it: z = -(s - s0)
    const z = (s) => -(s - travelled),
      bob = (i) => Math.sin(core.time * 2 + i) * 0.06;
    const turn = core.time * (calm ? 1 : 3.2),
      over = (Z) => Math.max(0, Z + 7) * 0.42; // gates rise a little so that none crosses the camera
    for (const o of ride.objs) {
      if (o.gone) continue;
      if (o.hit && o.kind !== "ramp") continue;
      if (o.act) {
        shark(o, z);
        continue;
      }
      if (o.kind === "ring") {
        fire(o, z(o.s));
        continue;
      }
      if (o.kind === "ramp") props.put("ramp", { x: o.x, z: z(o.s + KINDS.ramp.len / 2), s: 1.12 });
      else if (o.kind === "coin")
        props.put("coin", { x: o.x, y: o.y - 0.4 + bob(o.id) * 0.8, z: z(o.s), ry: turn + o.id * 0.5, s: 1.05 });
      else props.put(NAME[o.kind], { x: o.x, y: bob(o.id), z: z(o.s), ry: o.id, rz: bob(o.id + 2) * 0.8, s: 1.15 });
    }
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      f.t += dt;
      if (f.kind === "shark") {
        const u = clamp(f.t / 0.9);
        if (u >= 1) flying.splice(i, 1);
        else
          props.put("x.shark", {
            x: f.x + f.side * u * 2.6,
            y: Math.sin(Math.min(1, u * 1.6) * Math.PI) * 0.5 - u * 1.6,
            z: z(f.s) - u * 3,
            ry: f.side * (0.4 + u * 1.6),
            rx: u * 0.8,
            s: 1.25,
          });
        continue;
      }
      f.x += f.vx * dt;
      f.vy -= 18 * dt;
      f.y += f.vy * dt;
      f.r += dt * 5;
      if (f.t > 1.4) flying.splice(i, 1);
      else props.put(NAME[f.kind], { x: f.x, y: f.y, z: z(f.s), rx: f.r, rz: f.r * 0.6 });
    }
    if (ride.goal) {
      gate = calm ? 1 : Math.min(1, gate + dt * 1.6);
      props.put("x.goal", { x: 0, y: -(1 - ease(gate)) * 8 + over(z(ride.goal)), z: z(ride.goal) });
    }
    if (stage > 2 && !calm) lightning(dt);
    // Neon arches over the course and scenery at both sides
    let g = 0;
    const first = Math.ceil((travelled - 8) / ARCH_GAP);
    for (let k = Math.max(1, first); k < first + 3; k++) {
      const Z = z(k * ARCH_GAP);
      if (Z < -230 || (ride.goal && Math.abs(k * ARCH_GAP - ride.goal) < 48)) continue;
      props.put(k % 2 ? "x.arch" : "x.archWarm", { x: 0, y: over(Z), z: Z });
      if (g < 4) {
        const G = glow[g++];
        G.z = Z;
        G.y = 5;
        G.p = 0.55 * clamp((230 + Z) / 60);
        G.c = rgb(k % 2 ? NEON.turquoise : NEON.orange);
      }
    }
    for (; g < 4; g++) glow[g].p = 0;
    const row = Math.ceil((travelled - 10) / SIDE_GAP),
      far = core.level > 2 ? 9 : 15;
    for (let k = row; k < row + far; k++)
      for (const side of [-1, 1]) {
        const h = Math.abs(Math.sin(k * 12.9898 + side * 4.1) * 43758.5) % 1,
          x = side * (7.6 + h * 6),
          Z = z(k * SIDE_GAP + h * 6),
          sway = calm ? 0 : Math.sin(core.time * 0.9 + k) * 0.03;
        if (h < 0.42) {
          props.put(h < 0.2 ? "palm.a" : "palm.b", { x, y: -0.1, z: Z, ry: h * 40, rz: sway, s: 1.25 + h });
          props.put("x.sand", { x, z: Z, s: 0.8 + h });
        } else if (h < 0.55)
          props.put(h < 0.49 ? "flamingo.a" : "flamingo.b", {
            x: x + side * 1.4,
            y: -0.4,
            z: Z,
            ry: side * -1.2 + h,
            rz: sway,
            s: 2.3,
          });
        else if (h < 0.68) props.put("lamp", { x: side * 6.3, y: -0.3, z: Z, s: 1.25 });
      }
    core.bars = mix(core.bars, calm ? 0.35 : 0.75 + quick * 0.25, Math.min(1, dt * 1.5));
    core.grid = mix(core.grid, 0.75, Math.min(1, dt * 1.5));
    core.sun.r = 0.15 * core.P.sunScale * (1 + 0.035 * core.beat);
    core.skyline(-420, 7);
    core.traffic(dt, -400, 6.5, 260, true);

    // Kroko: yaw towards the turn, roll into it, a full spin over ramps
    // about 2.4 per second
    const blink = ride.safe > 0 && ride.stun <= 0 && !ride.over ? 0.5 + 0.5 * Math.sin(core.time * 15) : 1;
    kroko.x = ride.x;
    kroko.z = 0;
    kroko.y = ride.y + (ride.air ? 0 : bob(0) * 0.7) + 0.06 - land * 0.1;
    kroko.s = 1.25 * (blink < 0.35 ? 0.97 : 1);
    if (spin > 0) spin = ride.air ? Math.max(0.0001, 1 - clamp((14.2 - ride.vy) / 28.4)) : 0;
    kroko.yaw = kroko.side + lean * 0.35 + (spin > 0 ? ease(1 - spin) * Math.PI * 2 : 0);
    kroko.pitch = lean * 0.32;
    kroko.roll = ride.air ? clamp(ride.vy * 0.018, -0.2, 0.25) : -dip * 0.3;
    if (wobble > 0) {
      wobble = Math.max(0, wobble - dt / 1.05);
      const a = wobble * wobble;
      kroko.roll += Math.sin(wobble * 17) * 0.36 * a;
      kroko.pitch += Math.sin(wobble * 13 + 1) * 0.32 * a;
    }
    if (ended && ride.over === "goal" && !calm) finale(dt);
    // Small tricks: nose up, board sideways, tilt
    hop = ride.air && !ride.big ? clamp((10.2 - ride.vy) / 20.4) : 0;
    if (hop > 0 && trick) {
      const a = Math.sin(hop * Math.PI);
      if (trick === 1) kroko.roll += a * 0.42;
      else if (trick === 2) kroko.yaw += a * 0.95;
      else kroko.pitch += a * 0.5;
    }
    core.accent.light.position.set(ride.x, 2.6, 3.2);
    core.accent.color = rgb(ride.stun > 0 ? NEON.orange : NEON.turquoise);
    core.accent.power = 0.45;
    core.boat.x = ride.x;
    core.boat.z = 0.5;
    core.boat.dx = 0;
    core.boat.dz = -1;
    core.boat.wake = ride.air ? Math.max(0, core.boat.wake - dt * 6) : Math.min(1, core.boat.wake + dt * 5);
    trail.push(ride.x, ride.y + 0.12, ride.v * dt, ride.air ? 1 : 0.75);
    halo.position.set(ride.x, 0.05, 0.1);
    halo.scaling.setAll(1.7 - ride.y * 0.15);
    halo.fx.a = 0.28 * blink * clamp(1 - ride.y / 4);
    halo.fx.c = rgb(ride.safe > 0 ? NEON.orange : NEON.cyan);
    lines.fx.shift = (travelled * 1.35) % 90;
    lines.fx.a = calm ? 0 : (0.05 + quick * 0.3) * (ride.stun > 0 ? 0.2 : 1);
    if (!ride.air && !paused && !calm && core.time > sprayAt) {
      sprayAt = core.time + 0.035 / core.q.sparks;
      const d = Math.sign(lean) || (Math.random() < 0.5 ? 1 : -1),
        w = Math.abs(lean);
      core.spark(
        ride.x + d * 0.35,
        0.12,
        0.7,
        d * (1 + w * 4) + (Math.random() - 0.5),
        1.3 + Math.random() * 1.6 + w * 2,
        ride.v * 0.45,
        [0.5, 0.85, 1],
        0.45,
        0.07 + w * 0.05,
        9,
      );
      if (w > 0.3)
        core.burst(4, () => [
          ride.x + d * 0.4,
          0.1,
          0.8,
          d * (2 + Math.random() * 6),
          1 + Math.random() * 3.4,
          ride.v * 0.4 * Math.random(),
          [0.65, 0.95, 1],
          0.5,
          0.05,
          9,
        ]);
    }
    if (core.time > glintAt && ride.big && ride.air) {
      glintAt = core.time + 0.03;
      core.spark(ride.x, ride.y + 0.3, 0.6, (Math.random() - 0.5) * 2, 0.5, ride.v * 0.6, rgb(NEON.gold), 0.6, 0.16);
    }
  }

  /** A shark from the simulation. Only the fin shows until it is in its lane; then it turns around and grins. */
  function shark(o, z) {
    const d = o.at - ride.s,
      t = core.time,
      sway = Math.sin(t * 7 + o.id) * 0.13,
      near = 1 - clamp((d - o.v * 0.5) / (o.v * 0.4)),
      S0 = 1.25;
    let y = SWIM - 0.04,
      ry = 0,
      rx = 0,
      rz = 0;
    if (o.act === "along") {
      ry = Math.PI + sway;
      y += 0.04;
    } else if (o.act === "sweep") {
      const v = o.x - (o.was ?? o.x);
      o.was = o.x;
      o.head = mix(o.head ?? 0, Math.sign(v), Math.min(1, core.dt * 6));
      ry = o.head * 1.35 + sway;
      y += 0.1;
    } else {
      const dir = Math.sign(o.lane - o.from),
        side = ((1 - ease(near)) * dir * Math.PI) / 2;
      ry = side + sway * 0.6;
      y += near * 0.3;
      if (o.act === "leap") {
        rx = -(o.rise || 0) * 0.75 * (o.air ? 1 : 0);
        y += o.y / S0;
        if (o.air && o.u < 1) rz = -dir * 0.25;
      }
    }
    const dive = clamp(-d / 9);
    y -= dive * 1.4;
    if (o.act !== "leap" && z(o.s) < -95) return;
    props.put("x.shark", { x: o.x, y: y * S0, z: z(o.s), ry, rx, rz, s: S0 });
    // Splashes where it leaves and meets the water, foam behind the fin
    if (!!o.air !== !!o.flew) {
      o.flew = o.air;
      core.burst(12, () => [
        o.x,
        0.1,
        z(o.s),
        (Math.random() - 0.5) * 5,
        2 + Math.random() * 4,
        (Math.random() - 0.5) * 4,
        [0.65, 0.93, 1],
        0.7,
        0.16,
        9,
      ]);
    }
    if (!calm && !o.air && Math.random() < core.dt * 14)
      core.spark(o.x, 0.05, z(o.s), (Math.random() - 0.5) * 1.2, 0.7, ride.v * 0.3, [0.6, 0.9, 1], 0.6, 0.12, 2);
    // The ring on the water shows its lane in good time: turquoise with arrows can be jumped, orange cannot
    if (d > o.v * SOON || d < -1) return;
    const grow = ease((o.v * SOON - d) / (o.v * 0.35)),
      name = o.hop ? "x.markHop" : "x.mark",
      pulse = 1 + (calm ? 0 : Math.sin(t * 6) * 0.05);
    for (const l of o.act === "sweep" ? [o.from, o.lane] : [o.lane])
      props.put(name, { x: l * LANE, y: 0.07, z: z(o.at), s: Math.max(0.01, grow) * pulse });
  }

  /** Behind Kroko the ring closes quickly, so its flames never cross the camera. */
  function fire(o, Z) {
    const size = 1 - clamp((Z - 0.3) / 2.2),
      y = o.y + 1;
    if (size <= 0) return;
    const t = core.time + o.id;
    props.put("x.fire", {
      x: o.x,
      y,
      z: Z,
      rz: calm ? 0 : t * 1.7,
      s: size * (1 + (calm ? 0 : Math.sin(t * 9) * 0.025)),
    });
    props.put("x.fireStand", { x: o.x, y, z: Z - 0.1, s: size });
    if (!calm && Z > -70 && Math.random() < core.dt * 16) {
      const a = Math.random() * 6.3;
      core.spark(o.x + Math.sin(a) * 2.2, y + Math.cos(a) * 2.2, Z, 0, 1.6, 0, rgb(NEON.orange), 0.6, 0.16, -2);
    }
  }

  /** One soft bolt far behind the town every few seconds. */
  function lightning(dt) {
    if ((boltAt -= dt) < 0) {
      boltAt = 4.5 + Math.random() * 4;
      const side = Math.random() < 0.5 ? -1 : 1;
      bolt = {
        x: camX + side * (45 + Math.random() * (core.aspect < 1 ? 45 : 190)),
        h: 75 + Math.random() * 45,
        ry: Math.random() * 0.8,
        t: 0,
      };
    }
    flash.p = 0;
    if (!bolt) return;
    bolt.t += dt;
    const u = bolt.t / 0.55;
    if (u >= 1) {
      bolt = null;
      return;
    }
    flash.x = bolt.x;
    flash.p = Math.sin(Math.PI * u) * 0.8;
    props.put("x.bolt", { x: bolt.x, y: 6, z: -400, ry: bolt.ry, s: bolt.h, sx: 0.2 + 0.8 * Math.sin(Math.PI * u) });
  }

  /** Confetti from both posts while he glides through the gate. */
  function finale() {
    kroko.y += Math.abs(Math.sin(ended * 5.2)) * 0.5 * clamp(PARTY - ended);
    kroko.yaw += ease(ended / 0.9) * Math.PI * 2;
    if (core.time < fireAt) return;
    fireAt = core.time + 0.22;
    const list = [NEON.gold, NEON.pink, NEON.turquoise, NEON.orange];
    for (const s of [-1, 1])
      core.burst(12, (i) => [
        ride.x + s * 3.6,
        0.3,
        -3,
        -s * (0.5 + Math.random() * 3.4),
        6 + Math.random() * 6,
        (Math.random() - 0.5) * 3,
        rgb(list[i % 4]),
        1.4,
        0.2,
        9,
        0.5,
      ]);
  }

  return {
    sim,
    get paused() {
      return paused;
    },
    update(dt, real = dt) {
      warp = Math.min(1, warp + dt * 1.1);
      if (!paused && !ride.over) events(sim.tick(Math.min(real, 0.25) * warp));
      if (ended && !paused) {
        ended += dt;
        if (ended > (ride.over === "goal" ? PARTY : 1.3)) report();
        ride.s += ride.v * dt * Math.max(0.2, 1 - ended * 0.6);
        if (ride.y > 0) ride.y = Math.max(0, ride.y - dt * 5);
      }
      draw(paused ? 0 : dt);
      const n = ride.score;
      if (n !== shown) {
        shown = n;
        onScore && onScore(n);
      }
      const sec = Math.max(0, Math.ceil(ride.T - ride.t));
      if (sec !== left) {
        left = sec;
        onTime && onTime(sec, ride.T);
      }
    },
    close() {
      lines.fx.a = halo.fx.a = 0;
      trail.reset();
      rig.shake = rig.roll = 0;
      core.scroll = 0;
      core.boat.wake = 0;
      core.accent.power = 0;
      kroko.roll = kroko.pitch = 0;
      kroko.speed = 1;
    },
    api: {
      move(d) {
        if (!paused) sim.move(d);
      },
      jump() {
        if (!paused) sim.jump();
      },
      pause() {
        paused = true;
        kroko.speed = 0;
      },
      resume() {
        if (paused) {
          paused = false;
          warp = 0.25;
          kroko.speed = calm ? 0.7 : 1;
        }
      },
      stop() {
        if (ride.over) return report();
        sim.stop();
        events(sim.tick(0));
      },
    },
    LANE,
  };
}
