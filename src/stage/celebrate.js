// The two celebrations. Each is a short film with a few shots; the last shot keeps living until the app moves on.
//   level: the chest waits closed -> it springs open -> the car pulls up -> Kroko dances under lasers and fireworks
//   world: Kroko rides along the skyline on the roof of the car -> arrival at the stage -> trophy and big fireworks
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { clamp, mix, ease } from "./core.js";
import { rgb } from "./palette.js";

const rand = (a, b) => a + Math.random() * (b - a);
export const LENGTH = { level: 7, world: 12 };

export function createParty(core, S, fx) {
  const { props, rig, P: look } = core, NEON = look.hue, { kroko } = S, { lasers, spots, shine, aura, beams, lightsOn } = fx, calm = core.reducedMotion;
  const SONG = [NEON.turquoise, NEON.orange, NEON.cyan, NEON.gold, NEON.turquoise, NEON.pink].map(rgb);
  let P = null;

  // One soft burst that rains down and lights the water below it
  function rocket(x, y, z, c, size) {
    const g = { x, y, z, c, p: 0, size: 26, live: true, t: 0 }; core.glints.push(g); P.lights.push(g);
    core.burst(46, (i, n) => { const a = i * 2.39996, h = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - h * h), v = size * rand(0.9, 1.05); return [x, y, z, Math.cos(a) * r * v, h * v, Math.sin(a) * r * v, i % 4 ? c : [1, 0.92, 0.75], rand(1.5, 2.3), size * 0.11, size * 0.16, 1]; });
  }

  // hold: the chest stays closed until open() is called
  function start(kind, { hold = false } = {}) {
    const big = kind === "world", isl = big ? S.isles[S.isles.length - 1] : S.here, s = isl.s; S.here = isl; S.stand(isl);
    P = { kind, big, isl, hold, t: 0, coins: [], lights: [], poured: 0, nextCoin: 0, nextRocket: 0, opened: false, open: 0, shot: -1, drive: big && !calm ? 4.2 : 0 };
    P.cx = isl.x + (big ? 1.5 : 1.25) * s; P.cz = isl.z + (big ? 1.1 : 1.25) * s;
    P.spot = { x: isl.x - (big ? 0.9 : 0.85) * s, y: 0.5 * s, z: isl.z + 1.5 * s, s: s * 1.3, yaw: big ? 0.1 : 0.5 };
    Object.assign(kroko, P.spot); kroko.board(false);
    P.chest = props.put("chest", { x: P.cx, y: 0.5 * s, z: P.cz, s: s * (big ? 0.8 : 0.95), ry: -0.25 }); props.turn(P.chest, 0);
    P.road = { x: isl.x, y: 0.02 * s, z: isl.z + 4.3 * s, s: s * 0.85, sx: 60 };
    P.car = props.put("car", { x: isl.x - 30 * s, y: 0.03 * s, z: isl.z + 4.1 * s, s: s * 0.62, ry: Math.PI / 2 }); props.turn(P.car, 0);
    if (isl.car) { isl.car.s = 0.001; props.set(isl.car); props.turn(isl.car, 0); } // only one car at a time
    if (big) props.put("x.road", P.road);
    if (big) {
      P.cup = props.put("trophy", { x: isl.x + 0.35 * s, y: 0.5 * s, z: isl.z + 0.4 * s, s: 0.001 });
      for (const [x, z, r, n] of [[-3.3, 2.2, 0.6, "flamingo.a"], [3.4, 2, -0.6, "flamingo.b"], [-4.2, 0.6, 0.9, "flamingo.b"], [4.3, 0.3, -0.9, "flamingo.a"]]) S.sway.push(props.put(n, { x: isl.x + x * s, y: -0.15 * s, z: isl.z + z * s, s: s * 0.9, ry: r, ph: x, fast: true }));
      if (P.drive) for (let i = 0; i < 9; i++) props.put("lamp", { x: S.ox - 130 + i * 32, y: S.coast.s * 0.55, z: S.coast.z + S.coast.s * 2, s: S.coast.s * 0.8 });
    } else P.ball = props.put("x.disco", { x: isl.x, y: 11 * s, z: isl.z + 0.4 * s, s: s * 0.8 });
    if (!hold) kroko.play(P.drive ? "surf" : "wave", { fade: 0.15 });
    return P;
  }
  function open() { if (!P || !P.hold) return; P.hold = false; P.t = calm ? 0.2 : 0.9; }

  // Camera of the current shot. A new shot is a cut; inside a shot the camera glides.
  function camera(u) {
    const s = P.isl.s, tall = core.aspect < 1, L = P.isl, wide = tall ? 1.7 : 1, at = (ex, ey, ez, ax, ay, az, fov) => ({ eye: new Vector3(L.x + ex * s, ey * s, L.z + ez * s), at: new Vector3(L.x + ax * s, ay * s, L.z + az * s), fov: fov ?? (tall ? 0.86 : 0.74) });
    const drift = calm ? 0 : Math.sin(P.t * 0.45) * 0.7, hero = k => at(0.9 + drift + (1 - k) * 2.4, (P.big ? 2.4 : 2.1) - (1 - k) * 0.7, 1.6 + 7.9 * wide * (P.big ? 1.25 : 1.15) + (1 - k) * -1.5, -0.1, P.big ? 2.3 : 1.75, 0);
    if (P.hold) return { ...at(1.5 + drift * 0.3, 1.9, 1.5 + 5.4 * wide, 0.25, 1.25, 1.2), shot: 0 };
    if (calm) return { ...hero(1), shot: 1 };
    if (P.drive && u < P.drive) { // low beside the moving car, the town glides past
      const c = P.car, k = u / P.drive, q = c.s; return { shot: 1, eye: new Vector3(c.x + (3.4 - k * 5.6) * q, c.y + (1.2 + k * 0.5) * q, c.z + (tall ? 11.5 : 7.4) * q), at: new Vector3(c.x + (0.9 - k * 1.1) * q, c.y + 1.75 * q, c.z), fov: tall ? 0.8 : 0.7, roll: 0.03 };
    }
    const v = u - P.drive;
    if (P.big) return v < 2.7 ? { ...at(-3.6 + v * 0.55, 1.15, 9.2 * (tall ? 1.35 : 1), 0.2, 1.5, 2.6), shot: 2 } : { ...hero(ease((v - 2.7) / 2.4)), shot: 3 };
    if (u < 2.35) return { ...at(1.9 - (u - 0.9) * 0.35, 1.75 - (u - 0.9) * 0.2, 1.4 + 4.7 * wide - (u - 0.9) * 0.45, 0.3, 1.45, 1.1), shot: 0 };
    if (u < 3.9) return { ...at(4.2 - (u - 2.35) * 0.5, 0.85, 8.6 * (tall ? 1.25 : 1), 0.2, 1.25, 3), shot: 2 };
    return { ...hero(ease((u - 3.9) / 2.2)), shot: 3 };
  }

  function tick(dt) {
    const s = P.isl.s, L = P.isl, m = calm ? 0 : 1; if (P.hold) P.t += dt * 0; else P.t += dt; const u = P.t, v = u - P.drive;
    const lid = P.hold ? 0 : P.big ? ease((v - 1.5) / 0.6) : clamp((u - 0.9) / 0.34), spring = P.big ? lid : lid < 1 ? 1.12 * ease(lid) : 1 + 0.12 * Math.exp(-(u - 1.24) * 5) * Math.cos((u - 1.24) * 14), on = P.hold ? 0 : ease((P.big ? v - 2.4 : u - 3.7) / 1);
    P.open = lid; props.turn(P.chest, -1.25 * (calm ? lid : spring));

    if (P.drive && u < P.drive) { // the ride along the coast
      const c = S.coast, k = u / P.drive; Object.assign(P.car, { x: S.ox + mix(-64, 58, k), y: c.s * 0.55, z: c.z + 0.4 * c.s, s: c.s * 0.8, ry: Math.PI / 2 }); props.set(P.car); props.turn(P.car, u * 16); lightsOn(P.car, 1, 0.65);
      Object.assign(kroko, { x: P.car.x - 0.25 * P.car.s, y: P.car.y + 1.12 * P.car.s + Math.sin(u * 7) * 0.03, z: P.car.z, s: P.car.s * 0.92, yaw: 0, roll: Math.sin(u * 2.2) * 0.05, pitch: 0 });
      return { on: 0, u, v };
    }
    if (P.drive && !P.arrived) { P.arrived = true; Object.assign(kroko, P.spot, { roll: 0 }); kroko.play("wave", { fade: 0.05 }); Object.assign(P.car, { s: s * 0.62, y: 0.03 * s, z: L.z + 4.1 * s }); }

    if (lid > 0.05 && !P.opened) { P.opened = true; kroko.play(P.big ? "cheer3" : "open", { then: "dance" }); S.beat = 1; if (m) core.wave(P.cx, P.cz, NEON.gold, 0.7, 6 * s, 1.6); }
    // Coins leap out, land and stay
    const limit = Math.round((P.big ? 30 : 24) * (0.4 + 0.6 * core.q.sparks));
    if (lid > 0.4 && P.poured < limit && (calm ? !P.poured : u > P.nextCoin)) { for (let i = 0; i < (calm ? 8 : 2); i++) { P.poured++; P.coins.push({ o: props.put("coin", { x: P.cx, y: 1.1 * s, z: P.cz, s: s * 0.42 }), vx: rand(-1.9, 1.7) * s, vy: rand(4.4, 6.8) * s, vz: rand(0.1, 1.9) * s, r: rand(3, 8) }); } P.nextCoin = u + 0.06; }
    for (const c of P.coins) {
      const o = c.o; if (c.down) continue; c.vy -= 11 * s * dt; o.x += c.vx * dt; o.y += c.vy * dt; o.z += c.vz * dt; o.ry = (o.ry || 0) + c.r * dt; const land = Math.hypot(o.x - L.x, o.z - L.z) < 2.9 * s, floor = land ? 0.5 * s : -s;
      if (o.y < floor && c.vy < 0) { if (c.vy < -2.6 * s && land) { o.y = floor; c.vy *= -0.38; c.vx *= 0.6; c.vz *= 0.6; } else { c.down = true; o.rx = land ? 1.5 : 0; o.y = land ? floor + 0.06 * s : -3 * s; } } props.set(o);
    }
    // Light from the chest
    shine.position.set(P.cx, 0.98 * s, P.cz + 0.12 * s); shine.scaling.set(0.55 * s, 3.4 * s, 0.12 * s); shine.fx.a = 0.1 * lid * (0.85 + 0.15 * Math.sin(u * 3) * m); aura.position.set(P.cx, -0.4 * s, P.cz + 0.3 * s); aura.scaling.set(3.6 * s, 3.6 * s, 1); aura.fx.a = 0.12 * lid + (P.hold ? 0.07 + 0.03 * Math.sin(core.time * 2) * m : 0);
    core.accent.light.position.set(P.cx, 2 * s, P.cz + 1.2 * s); core.accent.color = rgb(NEON.gold); core.accent.power = 0.35 + 0.2 * lid;
    if (m && lid > 0.3 && Math.random() < dt * 16 * core.q.sparks) core.spark(P.cx + rand(-0.5, 0.5) * s, 1.1 * s, P.cz, rand(-0.4, 0.4) * s, rand(1, 2.4) * s, rand(-0.2, 0.4) * s, rgb(NEON.gold), 1.6, 0.09 * s);

    if (!P.big && !P.hold && !P.paved && (calm || u > 2.35)) { P.paved = true; props.put("x.road", P.road); }
    // The car rolls in, brakes and turns its nose to the audience
    if (!P.hold) {
      const t0 = P.big ? 0.1 : 2.1, w = P.big ? v : u, a = calm ? 1 : clamp((w - t0) / 1.7), run = 1 - (1 - a) ** 2.2, stop = ease((a - 0.72) / 0.28), x = P.big ? mix(-13, 0.75, run) : mix(-15, -2.1, run);
      P.car.x = L.x + x * s; P.car.ry = Math.PI / 2 - (P.big ? 0.42 : 0.5) * stop; P.car.rx = a < 1 ? 0.03 * Math.sin(stop * Math.PI) : 0; props.set(P.car); props.turn(P.car, x / 0.25); lightsOn(P.car, 1, 0.5 * Math.min(1, a * 3));
    }
    if (!P.big) {
      const b = P.ball; b.y = mix(10, tallBall(), calm ? 1 : P.hold ? 0 : ease((u - 3.6) / 1.2)) * s; b.ry = u * 0.9 * m; props.set(b);
      const q = u / 1.4, i = Math.floor(q), f = ease((q - i) * 1.6), blend = o => [0, 1, 2].map(k => mix(SONG[(i + o) % 6][k], SONG[(i + o + 1) % 6][k], calm ? 0 : f)), lamps = core.lamps, rim = blend(0), base = rgb(look.rim);
      lamps.rim.diffuse.set(...rim.map((c, k) => mix(base[k], c, on))); lamps.rim.intensity = mix(look.rimPower, 1.5, on); lamps.hemi.intensity = look.hemi * (1 - 0.2 * on);
      spots.forEach((d, j) => { const a = u * 0.5 * m + j * 1.047, r = (1.2 + 0.9 * Math.sin(u * 0.4 * m + j * 2)) * s; d.position.set(L.x + Math.cos(a) * r, 0.53 * s, L.z + 0.4 * s + Math.sin(a) * r); d.scaling.setAll(0.62 * s); d.fx.a = 0.5 * on; });
      lasers.forEach((l, j) => { l.position.set(L.x + (j < 3 ? -2.6 : 2.6) * s, 0.7 * s, L.z - 2.2 * s); l.scaling.set(0.17 * s, 17 * s, 1); l.rotation.z = (j < 3 ? -1 : 1) * (0.18 + (j % 3) * 0.24 + 0.16 * Math.sin(u * (0.9 + j * 0.13) * m + j)); l.fx.a = 0.7 * on; });
    } else {
      const up = ease((v - 2.2) / 1.6); P.cup.s = Math.max(0.001, s * 1.35 * up); P.cup.y = (0.5 + 1.5 * up + 0.06 * Math.sin(u * 2) * m) * s; P.cup.ry = u * 0.8 * m; props.set(P.cup);
    }
    // Fireworks: a handful for a level, a long show for a world
    const from = P.big ? P.drive + 2.6 : 4, till = P.big ? P.drive + 14 : 9;
    if (m && !P.hold && u > from && u < till && u > P.nextRocket) {
      P.nextRocket = u + (P.big ? rand(0.4, 0.62) : rand(0.65, 0.95)); const D = 150, dir = [rand(-0.75, 0.75), rand(0.2, 0.52)]; rocket(rig.eye.x + dir[0] * D * Math.min(1, core.aspect) * 0.45, rig.eye.y + dir[1] * D * (core.aspect < 1 ? 0.95 : 0.6), rig.eye.z - D, SONG[Math.floor(rand(0, 5.4))], rand(17, P.big ? 27 : 21));
    }
    for (const g of P.lights) { g.t += dt; g.p = 1.15 * Math.min(1, g.t / 0.25) * Math.exp(-Math.max(0, g.t - 0.25) * 1.7); }
    core.glints = core.glints.filter(g => !(g.live && g.t > 2.6)); core.glints.sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0)); // newest first, they win the limited reflection slots
    beams.forEach(b => { b.fx.a = Math.max(b.fx.a, 0.17 * on); });
    return { on, u, v };
  }
  const tallBall = () => 4.15;

  return { start, open, tick, camera, stop() { P = null; }, get state() { return P; } };
}
