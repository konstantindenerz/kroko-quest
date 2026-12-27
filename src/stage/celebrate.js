// The two celebrations. Each is a short film with a few shots; the last shot keeps living until the app moves on.
//   level: the chest waits closed -> it springs open -> the car pulls up -> Kroko dances under lasers and fireworks
//   world: Kroko rides along the skyline on the roof of the car -> arrival at the stage -> trophy and big fireworks
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { clamp, mix, ease } from "./core.js";
import { rgb } from "./palette.js";

const rand = (a, b) => a + Math.random() * (b - a);
export const LENGTH = { level: 7, world: 12 };

export function createParty(core, scene, fx) {
  const { props, rig, P: look } = core,
    NEON = look.hue,
    { kroko } = scene,
    { lasers, spots, shine, aura, beams, lightsOn } = fx,
    calm = core.reducedMotion;
  const SONG = [NEON.turquoise, NEON.orange, NEON.cyan, NEON.gold, NEON.turquoise, NEON.pink].map(rgb);
  let show = null;

  // One soft burst that rains down and lights the water below it
  function rocket(x, y, z, c, size) {
    const g = { x, y, z, c, p: 0, size: 26, live: true, t: 0 };
    core.glints.push(g);
    show.lights.push(g);
    core.burst(46, (i, n) => {
      const a = i * 2.39996,
        h = 1 - (2 * (i + 0.5)) / n,
        r = Math.sqrt(1 - h * h),
        v = size * rand(0.9, 1.05);
      return [
        x,
        y,
        z,
        Math.cos(a) * r * v,
        h * v,
        Math.sin(a) * r * v,
        i % 4 ? c : [1, 0.92, 0.75],
        rand(1.5, 2.3),
        size * 0.11,
        size * 0.16,
        1,
      ];
    });
  }

  // hold: the chest stays closed until open() is called
  function start(kind, { hold = false } = {}) {
    const big = kind === "world",
      isl = big ? scene.isles[scene.isles.length - 1] : scene.here,
      s = isl.s;
    scene.here = isl;
    scene.stand(isl);
    show = {
      kind,
      big,
      isl,
      hold,
      t: 0,
      coins: [],
      lights: [],
      poured: 0,
      nextCoin: 0,
      nextRocket: 0,
      opened: false,
      open: 0,
      shot: -1,
      drive: big && !calm ? 4.2 : 0,
    };
    show.cx = isl.x + (big ? 1.5 : 1.25) * s;
    show.cz = isl.z + (big ? 1.1 : 1.25) * s;
    show.spot = { x: isl.x - (big ? 0.9 : 0.85) * s, y: 0.5 * s, z: isl.z + 1.5 * s, s: s * 1.3, yaw: big ? 0.1 : 0.5 };
    Object.assign(kroko, show.spot);
    kroko.board(false);
    show.chest = props.put("chest", { x: show.cx, y: 0.5 * s, z: show.cz, s: s * (big ? 0.8 : 0.95), ry: -0.25 });
    props.turn(show.chest, 0);
    show.road = { x: isl.x, y: 0.02 * s, z: isl.z + 4.3 * s, s: s * 0.85, sx: 60 };
    show.car = props.put("car", { x: isl.x - 30 * s, y: 0.03 * s, z: isl.z + 4.1 * s, s: s * 0.62, ry: Math.PI / 2 });
    props.turn(show.car, 0);
    if (isl.car) {
      isl.car.s = 0.001;
      props.set(isl.car);
      props.turn(isl.car, 0);
    } // only one car at a time
    if (big) props.put("x.road", show.road);
    if (big) {
      show.cup = props.put("trophy", { x: isl.x + 0.35 * s, y: 0.5 * s, z: isl.z + 0.4 * s, s: 0.001 });
      for (const [x, z, r, n] of [
        [-3.3, 2.2, 0.6, "flamingo.a"],
        [3.4, 2, -0.6, "flamingo.b"],
        [-4.2, 0.6, 0.9, "flamingo.b"],
        [4.3, 0.3, -0.9, "flamingo.a"],
      ])
        scene.sway.push(
          props.put(n, { x: isl.x + x * s, y: -0.15 * s, z: isl.z + z * s, s: s * 0.9, ry: r, ph: x, fast: true }),
        );
      if (show.drive)
        for (let i = 0; i < 9; i++)
          props.put("lamp", {
            x: scene.ox - 130 + i * 32,
            y: scene.coast.s * 0.55,
            z: scene.coast.z + scene.coast.s * 2,
            s: scene.coast.s * 0.8,
          });
    } else show.ball = props.put("x.disco", { x: isl.x, y: 11 * s, z: isl.z + 0.4 * s, s: s * 0.8 });
    if (!hold) kroko.play(show.drive ? "surf" : "wave", { fade: 0.15 });
    return show;
  }
  function open() {
    if (!show || !show.hold) return;
    show.hold = false;
    show.t = calm ? 0.2 : 0.9;
  }

  // Camera of the current shot. A new shot is a cut; inside a shot the camera glides.
  function camera(u) {
    const s = show.isl.s,
      tall = core.aspect < 1,
      isle = show.isl,
      wide = tall ? 1.7 : 1,
      at = (ex, ey, ez, ax, ay, az, fov) => ({
        eye: new Vector3(isle.x + ex * s, ey * s, isle.z + ez * s),
        at: new Vector3(isle.x + ax * s, ay * s, isle.z + az * s),
        fov: fov ?? (tall ? 0.86 : 0.74),
      });
    const drift = calm ? 0 : Math.sin(show.t * 0.45) * 0.7,
      hero = (k) =>
        at(
          0.9 + drift + (1 - k) * 2.4,
          (show.big ? 2.4 : 2.1) - (1 - k) * 0.7,
          1.6 + 7.9 * wide * (show.big ? 1.25 : 1.15) + (1 - k) * -1.5,
          -0.1,
          show.big ? 2.3 : 1.75,
          0,
        );
    if (show.hold) return { ...at(1.5 + drift * 0.3, 1.9, 1.5 + 5.4 * wide, 0.25, 1.25, 1.2), shot: 0 };
    if (calm) return { ...hero(1), shot: 1 };
    if (show.drive && u < show.drive) {
      // low beside the moving car, the town glides past
      const c = show.car,
        k = u / show.drive,
        q = c.s;
      return {
        shot: 1,
        eye: new Vector3(c.x + (3.4 - k * 5.6) * q, c.y + (1.2 + k * 0.5) * q, c.z + (tall ? 11.5 : 7.4) * q),
        at: new Vector3(c.x + (0.9 - k * 1.1) * q, c.y + 1.75 * q, c.z),
        fov: tall ? 0.8 : 0.7,
        roll: 0.03,
      };
    }
    const v = u - show.drive;
    if (show.big)
      return v < 2.7
        ? { ...at(-3.6 + v * 0.55, 1.15, 9.2 * (tall ? 1.35 : 1), 0.2, 1.5, 2.6), shot: 2 }
        : { ...hero(ease((v - 2.7) / 2.4)), shot: 3 };
    if (u < 2.35)
      return {
        ...at(1.9 - (u - 0.9) * 0.35, 1.75 - (u - 0.9) * 0.2, 1.4 + 4.7 * wide - (u - 0.9) * 0.45, 0.3, 1.45, 1.1),
        shot: 0,
      };
    if (u < 3.9) return { ...at(4.2 - (u - 2.35) * 0.5, 0.85, 8.6 * (tall ? 1.25 : 1), 0.2, 1.25, 3), shot: 2 };
    return { ...hero(ease((u - 3.9) / 2.2)), shot: 3 };
  }

  function tick(dt) {
    const s = show.isl.s,
      isle = show.isl,
      motion = calm ? 0 : 1;
    if (show.hold) show.t += dt * 0;
    else show.t += dt;
    const u = show.t,
      v = u - show.drive;
    const lid = show.hold ? 0 : show.big ? ease((v - 1.5) / 0.6) : clamp((u - 0.9) / 0.34),
      spring = show.big
        ? lid
        : lid < 1
          ? 1.12 * ease(lid)
          : 1 + 0.12 * Math.exp(-(u - 1.24) * 5) * Math.cos((u - 1.24) * 14),
      on = show.hold ? 0 : ease((show.big ? v - 2.4 : u - 3.7) / 1);
    show.open = lid;
    props.turn(show.chest, -1.25 * (calm ? lid : spring));

    if (show.drive && u < show.drive) {
      // the ride along the coast
      const c = scene.coast,
        k = u / show.drive;
      Object.assign(show.car, {
        x: scene.ox + mix(-64, 58, k),
        y: c.s * 0.55,
        z: c.z + 0.4 * c.s,
        s: c.s * 0.8,
        ry: Math.PI / 2,
      });
      props.set(show.car);
      props.turn(show.car, u * 16);
      lightsOn(show.car, 1, 0.65);
      Object.assign(kroko, {
        x: show.car.x - 0.25 * show.car.s,
        y: show.car.y + 1.12 * show.car.s + Math.sin(u * 7) * 0.03,
        z: show.car.z,
        s: show.car.s * 0.92,
        yaw: 0,
        roll: Math.sin(u * 2.2) * 0.05,
        pitch: 0,
      });
      return { on: 0, u, v };
    }
    if (show.drive && !show.arrived) {
      show.arrived = true;
      Object.assign(kroko, show.spot, { roll: 0 });
      kroko.play("wave", { fade: 0.05 });
      Object.assign(show.car, { s: s * 0.62, y: 0.03 * s, z: isle.z + 4.1 * s });
    }

    if (lid > 0.05 && !show.opened) {
      show.opened = true;
      kroko.play(show.big ? "cheer3" : "open", { then: "dance" });
      scene.beat = 1;
      if (motion) core.wave(show.cx, show.cz, NEON.gold, 0.7, 6 * s, 1.6);
    }
    // Coins leap out, land and stay
    const limit = Math.round((show.big ? 30 : 24) * (0.4 + 0.6 * core.q.sparks));
    if (lid > 0.4 && show.poured < limit && (calm ? !show.poured : u > show.nextCoin)) {
      for (let i = 0; i < (calm ? 8 : 2); i++) {
        show.poured++;
        show.coins.push({
          o: props.put("coin", { x: show.cx, y: 1.1 * s, z: show.cz, s: s * 0.42 }),
          vx: rand(-1.9, 1.7) * s,
          vy: rand(4.4, 6.8) * s,
          vz: rand(0.1, 1.9) * s,
          r: rand(3, 8),
        });
      }
      show.nextCoin = u + 0.06;
    }
    for (const c of show.coins) {
      const o = c.o;
      if (c.down) continue;
      c.vy -= 11 * s * dt;
      o.x += c.vx * dt;
      o.y += c.vy * dt;
      o.z += c.vz * dt;
      o.ry = (o.ry || 0) + c.r * dt;
      const land = Math.hypot(o.x - isle.x, o.z - isle.z) < 2.9 * s,
        floor = land ? 0.5 * s : -s;
      if (o.y < floor && c.vy < 0) {
        if (c.vy < -2.6 * s && land) {
          o.y = floor;
          c.vy *= -0.38;
          c.vx *= 0.6;
          c.vz *= 0.6;
        } else {
          c.down = true;
          o.rx = land ? 1.5 : 0;
          o.y = land ? floor + 0.06 * s : -3 * s;
        }
      }
      props.set(o);
    }
    // Light from the chest
    shine.position.set(show.cx, 0.98 * s, show.cz + 0.12 * s);
    shine.scaling.set(0.55 * s, 3.4 * s, 0.12 * s);
    shine.fx.a = 0.1 * lid * (0.85 + 0.15 * Math.sin(u * 3) * motion);
    aura.position.set(show.cx, -0.4 * s, show.cz + 0.3 * s);
    aura.scaling.set(3.6 * s, 3.6 * s, 1);
    aura.fx.a = 0.12 * lid + (show.hold ? 0.07 + 0.03 * Math.sin(core.time * 2) * motion : 0);
    core.accent.light.position.set(show.cx, 2 * s, show.cz + 1.2 * s);
    core.accent.color = rgb(NEON.gold);
    core.accent.power = 0.35 + 0.2 * lid;
    if (motion && lid > 0.3 && Math.random() < dt * 16 * core.q.sparks)
      core.spark(
        show.cx + rand(-0.5, 0.5) * s,
        1.1 * s,
        show.cz,
        rand(-0.4, 0.4) * s,
        rand(1, 2.4) * s,
        rand(-0.2, 0.4) * s,
        rgb(NEON.gold),
        1.6,
        0.09 * s,
      );

    if (!show.big && !show.hold && !show.paved && (calm || u > 2.35)) {
      show.paved = true;
      props.put("x.road", show.road);
    }
    // The car rolls in, brakes and turns its nose to the audience
    if (!show.hold) {
      const t0 = show.big ? 0.1 : 2.1,
        w = show.big ? v : u,
        a = calm ? 1 : clamp((w - t0) / 1.7),
        run = 1 - (1 - a) ** 2.2,
        stop = ease((a - 0.72) / 0.28),
        x = show.big ? mix(-13, 0.75, run) : mix(-15, -2.1, run);
      show.car.x = isle.x + x * s;
      show.car.ry = Math.PI / 2 - (show.big ? 0.42 : 0.5) * stop;
      show.car.rx = a < 1 ? 0.03 * Math.sin(stop * Math.PI) : 0;
      props.set(show.car);
      props.turn(show.car, x / 0.25);
      lightsOn(show.car, 1, 0.5 * Math.min(1, a * 3));
    }
    if (!show.big) {
      const b = show.ball;
      b.y = mix(10, tallBall(), calm ? 1 : show.hold ? 0 : ease((u - 3.6) / 1.2)) * s;
      b.ry = u * 0.9 * motion;
      props.set(b);
      const q = u / 1.4,
        i = Math.floor(q),
        f = ease((q - i) * 1.6),
        blend = (o) => [0, 1, 2].map((k) => mix(SONG[(i + o) % 6][k], SONG[(i + o + 1) % 6][k], calm ? 0 : f)),
        lamps = core.lamps,
        rim = blend(0),
        base = rgb(look.rim);
      lamps.rim.diffuse.set(...rim.map((c, k) => mix(base[k], c, on)));
      lamps.rim.intensity = mix(look.rimPower, 1.5, on);
      lamps.hemi.intensity = look.hemi * (1 - 0.2 * on);
      spots.forEach((d, j) => {
        const a = u * 0.5 * motion + j * 1.047,
          r = (1.2 + 0.9 * Math.sin(u * 0.4 * motion + j * 2)) * s;
        d.position.set(isle.x + Math.cos(a) * r, 0.53 * s, isle.z + 0.4 * s + Math.sin(a) * r);
        d.scaling.setAll(0.62 * s);
        d.fx.a = 0.5 * on;
      });
      lasers.forEach((l, j) => {
        l.position.set(isle.x + (j < 3 ? -2.6 : 2.6) * s, 0.7 * s, isle.z - 2.2 * s);
        l.scaling.set(0.17 * s, 17 * s, 1);
        l.rotation.z = (j < 3 ? -1 : 1) * (0.18 + (j % 3) * 0.24 + 0.16 * Math.sin(u * (0.9 + j * 0.13) * motion + j));
        l.fx.a = 0.7 * on;
      });
    } else {
      const up = ease((v - 2.2) / 1.6);
      show.cup.s = Math.max(0.001, s * 1.35 * up);
      show.cup.y = (0.5 + 1.5 * up + 0.06 * Math.sin(u * 2) * motion) * s;
      show.cup.ry = u * 0.8 * motion;
      props.set(show.cup);
    }
    // Fireworks: a handful for a level, a long show for a world
    const from = show.big ? show.drive + 2.6 : 4,
      till = show.big ? show.drive + 14 : 9;
    if (motion && !show.hold && u > from && u < till && u > show.nextRocket) {
      show.nextRocket = u + (show.big ? rand(0.4, 0.62) : rand(0.65, 0.95));
      const D = 150,
        dir = [rand(-0.75, 0.75), rand(0.2, 0.52)];
      rocket(
        rig.eye.x + dir[0] * D * Math.min(1, core.aspect) * 0.45,
        rig.eye.y + dir[1] * D * (core.aspect < 1 ? 0.95 : 0.6),
        rig.eye.z - D,
        SONG[Math.floor(rand(0, 5.4))],
        rand(17, show.big ? 27 : 21),
      );
    }
    for (const g of show.lights) {
      g.t += dt;
      g.p = 1.15 * Math.min(1, g.t / 0.25) * Math.exp(-Math.max(0, g.t - 0.25) * 1.7);
    }
    core.glints = core.glints.filter((g) => !(g.live && g.t > 2.6));
    // newest first, they win the limited reflection slots
    core.glints.sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0));
    beams.forEach((b) => {
      b.fx.a = Math.max(b.fx.a, 0.17 * on);
    });
    return { on, u, v };
  }
  const tallBall = () => 4.15;

  return {
    start,
    open,
    tick,
    camera,
    stop() {
      show = null;
    },
    get state() {
      return show;
    },
  };
}
