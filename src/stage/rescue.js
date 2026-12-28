import { clamp, mix, ease } from "./core.js";
import { rgb } from "./palette.js";

export const FIGURES = ["sealion", "pelican"];
// Seconds: first ride, between two rides, after a mastered island, length of a call
const FIRST = [18, 26];
const EVERY = [60, 90];
const AFTER = 4;
const TALK = 4;
// Model units, bow towards +z
const LENGTH = 3.7;
const HEAD = 2.3;
const STAND = -0.42;
const MOUTH = [-0.2, 1.9, -0.22];
const rand = ([a, b]) => a + Math.random() * (b - a);

function wakeShape() {
  const positions = [],
    uvs = [],
    indices = [];
  const strip = (n, at) => {
    const b = positions.length / 3;
    for (let i = 0; i <= n; i++) {
      const [p, q, v] = at(i / n);
      positions.push(...p, ...q);
      uvs.push(0, v, 1, v);
      if (i < n) {
        const k = b + i * 2;
        indices.push(k, k + 1, k + 3, k, k + 3, k + 2);
      }
    }
  };
  for (const s of [-1, 1]) {
    strip(8, (u) => {
      const z = 1.1 - 8.6 * u,
        x = 0.42 + 2.5 * u ** 0.85,
        w = 0.02 + 0.68 * u ** 0.7;
      return [[s * (x - w), 0.03, z], [s * (x + w), 0.03, z], u];
    });
    strip(7, (u) => {
      const z = 1.6 - 2.4 * u,
        r = Math.sin(Math.PI * u) ** 0.8;
      return [[s * (0.08 + 0.57 * u), 0, z], [s * (0.08 + 0.57 * u + 0.6 * r), 0.55 * r, z - 0.2 * r], 0.1 + 0.8 * u];
    });
  }
  strip(6, (u) => {
    const z = -1.3 - 6.2 * u,
      w = 0.1 + 0.95 * u ** 0.5;
    return [[-w, 0.02, z], [w, 0.02, z], u];
  });
  // Glow under the hull
  const mid = positions.length / 3,
    n = 20;
  positions.push(0, 0.01, 0);
  uvs.push(0.5, 0.62);
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    positions.push(Math.sin(a) * 1.9, 0.01, Math.cos(a) * 3);
    uvs.push(0, 0.62);
    if (i < n) indices.push(mid, mid + 1 + i, mid + 2 + i);
  }
  return { positions, uvs, indices };
}

// The hair comes last so that only the end of the buffer is updated per frame
function assemble(models, figure) {
  const d = { positions: [], normals: [], colors: [], indices: [], mat: "gloss", dynamic: true };
  let hair = 0,
    body = 0;
  for (const name of ["boat", figure, figure + ".hair"]) {
    if (name === figure) body = d.positions.length;
    else if (name !== "boat") hair = d.positions.length;
    for (const p of models["rescue." + name].parts) {
      const base = d.positions.length / 3;
      d.positions.push(...p.positions);
      d.normals.push(...p.normals);
      d.indices.push(...p.indices.map((i) => i + base));
      // Over-bright vertex colours stand in for the neon material and save a draw call
      if (p.mat === "neon")
        for (let i = 0; i < p.positions.length; i += 3) d.colors.push(...p.color.map((c) => 0.5 + c * 2.4), 1);
      else d.colors.push(...p.colors);
    }
  }
  return { d, body, hair };
}

/**
 * view(): { mode, busy, layout, ox, kroko, isles: [{ x, z, r, top }] }.
 * speaker: { look(), fits(way), start(found), move(at), end(), mastered }
 * way: { from, to, dir, kroko, aside }, aside: rather ahead than above. from/to/at: { mouth, top, unit } in px
 */
export function createRescue(core, models, view, { figure = FIGURES[0] } = {}) {
  const calm = core.reducedMotion,
    wake = core.shape(wakeShape(), 5, "#a8ecff"),
    glint = { x: 0, y: 0.9, z: 0, c: rgb("#19e3d6"), p: 0, size: 1, live: true };
  let mesh = null,
    rest = null,
    now = null,
    speaker = null,
    ride = null,
    wait = rand(FIRST),
    still = 0,
    side = Math.random() < 0.5 ? -1 : 1,
    turned = 0;

  function setFigure(name) {
    const { d, body, hair } = assemble(models, FIGURES.includes(name) ? name : FIGURES[0]);
    mesh?.dispose();
    mesh = core.mesh("rescue", d);
    mesh.material = core.material("gloss");
    mesh.isVisible = false;
    turned = 0;
    const P = Float32Array.from(d.positions),
      far = [1e9, -1e9];
    for (let i = hair; i < P.length; i += 3) {
      far[0] = Math.min(far[0], P[i + 2]);
      far[1] = Math.max(far[1], P[i + 2]);
    }
    rest = { P, N: Float32Array.from(d.normals), body, hair, far };
    now = P.slice(hair);
  }
  setFigure(figure);

  function turnFigure(a) {
    if (a === turned) return;
    turned = a;
    const P = rest.P.slice(),
      N = rest.N.slice(),
      c = Math.cos(a),
      s = Math.sin(a);
    const spin = (A, i, o) => {
      const x = A[i],
        z = A[i + 2] - o;
      A[i] = x * c + z * s;
      A[i + 2] = z * c - x * s + o;
    };
    for (let i = rest.body; i < rest.hair; i += 3) {
      spin(P, i, STAND);
      spin(N, i, 0);
    }
    mesh.updateVerticesData("position", P);
    mesh.updateVerticesData("normal", N);
  }

  function flutter(power) {
    const { P, hair, far } = rest,
      t = core.time,
      l = far[1] - far[0];
    for (let i = 0; i < now.length; i += 3) {
      const x = P[hair + i],
        y = P[hair + i + 1],
        z = P[hair + i + 2],
        w = clamp((far[1] - z) / l) ** 1.6 * power,
        a = t * 11 + z * 6 + x * 9;
      now[i] = x + Math.sin(a * 0.8 + y * 7) * 0.07 * w;
      now[i + 1] = y + (Math.sin(a) * 0.11 + Math.sin(a * 1.7 + 1) * 0.05) * w;
      now[i + 2] = z + Math.cos(a * 0.9) * 0.05 * w;
    }
    mesh.getVertexBuffer("position").updateDirectly(now, hair * 4, true);
  }

  // o.m = -1 mirrors the boat
  function pose(o, power) {
    const t = calm ? 0 : core.time,
      k = o.s;
    mesh.isVisible = true;
    mesh.scaling.set(k * o.m, k, k);
    mesh.position.set(o.x, o.y + (Math.sin(t * 5.3) * 0.035 + 0.03) * k * power, o.z);
    mesh.rotation.set(
      calm ? 0 : -0.035 - 0.05 * power + Math.sin(t * 5.3 + 1) * 0.018 * power,
      o.ry,
      calm ? 0 : Math.sin(t * 2.1) * 0.03,
    );
    wake.position.set(o.x, 0.04 + Math.min(0, o.y), o.z);
    wake.rotation.y = o.ry;
    wake.scaling.set(k, k * power, k * (0.45 + 0.55 * power));
    wake.fx.a = o.y < -0.2 ? 0 : calm ? 0.12 : 0.3 + 0.55 * power + Math.sin(t * 17) * 0.05;
    Object.assign(glint, { x: o.x, z: o.z + k * 0.6, y: 0.9 * k, p: 0.5, size: 1.1 * k });
    if (!core.glints.includes(glint)) core.glints.push(glint);
    if (!calm) flutter(0.45 + 0.55 * power);
  }
  const spot = (o, [x, y, z]) => {
    const c = Math.cos(o.ry),
      n = Math.sin(o.ry),
      X = x * o.m * o.s,
      Z = z * o.s;
    return core.project(o.x + X * c + Z * n, o.y + y * o.s, o.z - X * n + Z * c);
  };
  const where = (o) => {
    const mouth = spot(o, turned ? [0, MOUTH[1], STAND] : MOUTH),
      top = spot(o, [0, HEAD, STAND]),
      foot = spot(o, [0, 0, STAND]);
    return { mouth, top, unit: (foot.y - top.y) / HEAD };
  };
  const krokoBox = ({ kroko: k }) => {
    const a = core.project(k.x, k.y + 2.1 * k.s, k.z),
      b = core.project(k.x, k.y - 0.25 * k.s, k.z),
      w = (b.y - a.y) * 0.55;
    return { left: a.x - w, right: a.x + w, top: a.y, bottom: b.y };
  };
  function hush() {
    if (ride?.talking) {
      ride.talking = false;
      speaker?.end();
    }
  }
  function stop() {
    hush();
    ride = null;
    if (mesh.isVisible) {
      mesh.isVisible = false;
      wake.fx.a = 0;
      const i = core.glints.indexOf(glint);
      if (i >= 0) core.glints.splice(i, 1);
    }
  }

  // Finds the lane and the stretch where no island hides the lifeguard during the call
  function plan(v, dir) {
    const { W, H } = core,
      L = v.layout,
      t = Math.tan(L.fov / 2),
      a = Math.atan(L.horizon * t),
      c = Math.cos(a),
      n = Math.sin(a),
      near = v.isles.filter((o) => o.z > -150); // the finale may lie at the horizon
    const px = (x, y, z) => {
      const d = (L.height - y) * n - z * c;
      return {
        x: (((x - v.ox) / (d * t * core.aspect) + 1) * W) / 2,
        y: ((1 - ((y - L.height) * c - z * n) / (d * t)) * H) / 2,
      };
    };
    const wide = L.row ? clamp(W * 0.17, 170, Math.max(170, H * 0.36)) : clamp(Math.min(W * 0.38, H * 0.18), 100, 230),
      back = Math.min(-40, ...near.map((o) => o.z - o.r)),
      half = wide / 2 + 14,
      unit = wide / LENGTH,
      slow = Math.min(W * 0.05, 44),
      run = calm ? 0 : Math.max(0, Math.min(slow * (TALK + 0.4), W - 2 * half)),
      kroko = krokoBox(v);
    const walls = near.map((o) => ({
        l: px(o.x - o.r, 0, o.z).x,
        r: px(o.x + o.r, 0, o.z).x,
        y: px(o.x, o.top, o.z).y,
      })),
      list = [];
    // Lanes further out show the lifeguard above the roofs of the islands
    for (const low of [0.3, 0.24, 0.2, 0.17, 0.14]) {
      let z = Math.min(back, L.height / Math.tan(Math.atan((L.horizon - low) * t) - a)),
        s = 1,
        d = 1;
      for (let i = 0; i < 4; i++) {
        d = L.height * n - z * c;
        s = ((wide / W) * 2 * d * t * core.aspect) / LENGTH;
        if (z > back - 1.1 * s) z = back - 1.1 * s;
      }
      const foot = px(v.ox, 0, z).y,
        world = (x) => v.ox + ((x / W) * 2 - 1) * d * t * core.aspect;
      const at = (x) => {
        const f = x + STAND * unit * dir;
        return {
          mouth: { x: f + 0.3 * unit * dir, y: foot - MOUTH[1] * unit },
          top: { x: f, y: foot - HEAD * unit },
          unit,
        };
      };
      const hidden = (x) => {
        const f = x + STAND * unit * dir;
        return walls.reduce((sum, w) => {
          const over = clamp((Math.min(w.r, f + 0.6 * unit) - Math.max(w.l, f - 0.6 * unit)) / unit);
          return sum + over * clamp((foot - 0.5 * unit - w.y) / ((HEAD - 0.5) * unit));
        }, 0);
      };
      for (let i = 0; i <= 24; i++) {
        const from = mix(half, W - half - run, i / 24),
          x0 = dir > 0 ? from : from + run,
          x1 = x0 + dir * run;
        let score = (Math.abs(from + run / 2 - W / 2) / W) * 0.2 + (0.3 - low) * 0.8;
        for (const u of [0, 0.25, 0.5, 0.75, 1]) score += 2 * hidden(mix(x0, x1, u));
        list.push({ x0, x1, score, z, s, world, from: at(x0), to: at(x1) });
      }
    }
    speaker?.look();
    list.sort((p, q) => p.score - q.score);
    let words = null;
    const found =
      speaker &&
      list.find((p) => p.score < list[0].score + 1.6 && (words = speaker.fits({ from: p.from, to: p.to, dir, kroko })));
    return {
      kind: "bay",
      dir,
      wide,
      half,
      slow,
      fast: Math.max(W * 0.2, slow * 2),
      ...(found || list[0]),
      speaks: words,
    };
  }
  function start(v) {
    side = -side;
    let p = plan(v, side);
    const other = plan(v, -side);
    if (speaker && !p.speaks !== !other.speaks ? other.speaks : other.score < p.score - 0.15) {
      p = other;
      side = -side;
    }
    ride = {
      ...p,
      x: calm ? (p.x0 + p.x1) / 2 : p.dir > 0 ? -p.half : core.W + p.half,
      v: p.fast,
      t: 0,
      said: 0,
      sunk: 0,
      talking: false,
    };
    turnFigure(0);
  }
  const speak = (at) => {
    if (!ride.talking) {
      ride.talking = true;
      speaker?.start(ride.speaks);
    }
    speaker?.move(at);
  };

  function tickBay(dt, v) {
    const R = ride,
      o = { x: 0, y: 0, z: R.z, s: R.s, m: R.dir > 0 ? 1 : -1, ry: R.dir * (Math.PI / 2 - 0.2) };
    if (calm) {
      o.x = R.world(R.x);
      pose(o, 0);
    } else {
      const gone = (R.x - R.x0) * R.dir,
        lead = R.fast * 0.45,
        talk = R.speaks && R.said < TALK,
        slow = gone > -lead && (R.speaks ? talk : gone < (R.x1 - R.x0) * R.dir);
      R.v += ((slow ? R.slow : R.fast) - R.v) * (1 - Math.exp(-dt * 2.6));
      R.x += R.v * R.dir * dt;
      o.x = R.world(R.x);
      const power = clamp((R.v - R.slow) / (R.fast - R.slow));
      if (v.mode !== "map") R.sunk = Math.min(1, R.sunk + dt * 1.6);
      o.y = -3 * o.s * ease(R.sunk);
      pose(o, 0.35 + 0.65 * power);
      if (!R.sunk && Math.random() < dt * (4 + 10 * power))
        core.spark(
          o.x + R.dir * 1.2 * o.s,
          0.1 * o.s,
          o.z + 0.5 * o.s,
          R.dir * rand([-1, 1]) * o.s,
          rand([0.8, 2]) * o.s,
          rand([0.4, 1.4]) * o.s,
          [0.6, 0.92, 1],
          0.6,
          0.09 * o.s,
          4 * o.s,
        );
      if (R.sunk >= 1 || (R.x - core.W / 2) * R.dir > core.W / 2 + R.half) return stop();
    }
    if (v.mode !== "map" || v.busy) return hush();
    const due = R.speaks && R.said < TALK && (calm ? R.call : (R.x - R.x0) * R.dir >= 0);
    if (due && !calm && !R.said) {
      // The camera sways, so the planned place can be off by some pixels
      const at = where(o);
      const move = R.to.top.x - R.from.top.x;
      const to = { ...at, mouth: { ...at.mouth, x: at.mouth.x + move }, top: { ...at.top, x: at.top.x + move } };
      speaker?.look();
      R.speaks = speaker?.fits({ from: at, to, dir: R.dir, kroko: krokoBox(v) });
      if (!R.speaks) return;
    }
    if (due) {
      R.said += dt;
      speak(where(o));
    } else hush();
    if (calm && R.call && R.said >= TALK) {
      R.call = false;
      wait = rand(EVERY);
    }
  }

  // Wide windows have room outside the arches. Upright ones do not: there it keeps between obstacles and arches, and far
  // enough ahead to be whole in the picture.
  function tickCourse(dt, v) {
    const R = ride;
    R.t += dt;
    const u = R.t,
      come = 1.5,
      [x, far] = core.aspect < 1 ? [3.95, -14] : [5.6, -9],
      // He waits a moment for a free place, for example while Kroko flies past
      leave = R.from ? R.from + TALK + 0.6 : come + 1.5,
      slow = (t) => far - (t - come) * 1.1,
      z = u < come ? mix(16, far, ease(u / come)) : u < leave ? slow(u) : slow(leave) - 26 * (u - leave) ** 1.6;
    if (z < -170) return stop();
    const o = { x: R.dir * x, y: 0, z, s: 1.2, m: R.dir > 0 ? -1 : 1, ry: Math.PI - R.dir * 0.12 };
    pose(o, u > come && u < leave ? 0.6 : 1);
    if (u < come || u > leave || u > R.from + TALK) return hush();
    const at = where(o);
    if (!R.from) {
      speaker?.look();
      R.speaks = speaker?.fits({ from: at, to: at, dir: R.dir, aside: true, kroko: krokoBox(v) });
      if (R.speaks) R.from = u;
    }
    if (R.from) speak(at);
  }

  return {
    set speaker(s) {
      hush();
      speaker = s;
      if (s?.mastered) wait = Math.min(wait, AFTER);
      if (calm && ride?.kind === "bay") stop();
    },
    soon(seconds = 0) {
      wait = Math.min(wait, seconds);
    },
    /** One ride beside the surf course, by default away from Kroko. side: 1 right, -1 left. */
    pass({ side: dir = view().kroko.x > 0 ? -1 : 1 } = {}) {
      if (view().mode !== "surf" || ride || calm) return false;
      ride = { kind: "course", dir: dir < 0 ? -1 : 1, t: 0, talking: false };
      turnFigure(-1.9);
      return true;
    },
    reset() {
      if (ride) wait = Math.max(calm ? 0 : 5, Math.min(wait, 9));
      stop();
      still = 0;
    },
    tick(dt) {
      const v = view();
      wait -= dt;
      still = v.mode === "map" && !v.busy ? still + dt : 0;
      if (ride?.kind === "course") return v.mode === "surf" ? tickCourse(dt, v) : stop();
      if (ride && !["map", "play"].includes(v.mode)) return stop();
      if (ride && calm && v.mode !== "map") return stop();
      if (!ride && v.mode === "map" && (calm ? still > 0.5 : wait <= 0 && still > 2.5)) {
        start(v);
        if (!calm) wait = rand(EVERY);
      }
      if (ride && calm && wait <= 0 && still > 2.5 && !ride.call) {
        speaker?.look();
        ride.speaks = speaker?.fits({ from: ride.from, to: ride.from, dir: ride.dir, kroko: krokoBox(v) });
        // The signs may have changed since the boat was placed
        if (!ride.speaks) start(v);
        ride.said = 0;
        ride.call = !!ride.speaks;
        if (!ride.call) wait = rand(EVERY);
      }
      if (ride) tickBay(dt, v);
    },
    state: () => ({
      riding: ride?.kind || "",
      talking: !!ride?.talking,
      speaks: !!ride?.speaks,
      dir: ride?.dir || 0,
      wait,
      visible: mesh.isVisible,
      triangles: mesh.getTotalIndices() / 3,
    }),
  };
}
