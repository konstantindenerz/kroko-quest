// Surf simulation: pure logic without rendering, so it can be tested in Node.
// Fixed time step, seeded randomness. Units are metres and seconds; the ride moves towards growing s.
const STEP = 1 / 120;
export const LANE = 2.3; // distance between lane centres
export const START_SPEED = 13,
  END_SPEED = 23; // speed at the start and at the end
const GRAV = 26,
  JUMP = 10.2,
  RAMP = 14.2; // jump: about 0.78 s and 2.0 m high, ramp: 1.1 s and 3.9 m
const LANE_TIME = 0.17; // duration of a lane change
const STUN = 0.7,
  SAFE = 1.7; // dazed after a hit; SAFE is the total time without further hits
const BODY = 0.55; // half length of the board that counts for collisions
const AHEAD = 95; // how far ahead the course is built

// len: length, h: height, w: half width (generous in favour of the player)
export const KINDS = {
  buoy: { len: 1.0, h: 1.35, w: 0.62 },
  crate: { len: 1.2, h: 0.95, w: 0.75 },
  float: { len: 1.6, h: 1.5, w: 0.8 },
  boat: { len: 5.6, h: 1.9, w: 0.85 },
  ramp: { len: 3.0, h: 0, w: 0.95 },
  coin: { len: 0, h: 0, w: 0.95 },
};

function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clampLane = (l) => Math.max(-1, Math.min(1, l));

export function createSurf({ seed = 1, seconds = 60, lives = 3 } = {}) {
  const duration = Math.max(5, Math.min(60, seconds));
  const rand = rng(seed);
  const ride = {
    t: 0,
    T: duration,
    s: 0,
    v: START_SPEED,
    lane: 0,
    x: 0,
    vx: 0,
    y: 0,
    vy: 0,
    air: false,
    big: false,
    lives,
    stun: 0,
    safe: 0,
    coins: 0,
    bonus: 0,
    score: 0,
    over: null,
    objs: [],
    events: [],
    rows: [], // rows built so far with their free lane, for tests and the demo pilot
  };
  let id = 0,
    next = 34,
    free = 0,
    acc = 0,
    queued = 0,
    rowNo = 0;

  const speedAt = (t) => START_SPEED + (END_SPEED - START_SPEED) * Math.min(1, t / 60);
  const add = (kind, lane, s, y = 0) => {
    const o = { id: ++id, kind, lane, x: lane * LANE, s, y, hit: false, gone: false };
    ride.objs.push(o);
    return o;
  };

  // A row blocks at most two lanes. The free lane moves by at most one per row,
  // and the gap between two rows always leaves time to react and switch.
  function buildRow() {
    const tHere = ride.t + (next - ride.s) / Math.max(ride.v, START_SPEED);
    const hard = Math.min(1, tHere / 55);
    const v = speedAt(tHere);
    const prev = free;
    if (rand() < 0.62) free = clampLane(free + (rand() < 0.5 ? -1 : 1));
    const blocked = [];
    let end = next;
    const others = [-1, 0, 1].filter((l) => l !== free);
    const n = rowNo < 2 ? 1 : rand() < 0.35 + 0.45 * hard ? 2 : 1;
    if (n === 1) blocked.push(others[rand() < 0.5 ? 0 : 1]);
    else blocked.push(...others);
    // A ramp sits on the free lane: taking it launches the player over the row.
    const ramp = rowNo > 2 && rand() < 0.2;
    if (ramp) add("ramp", free, next);
    for (const l of blocked) {
      const r = rand();
      const kind = r < 0.34 ? "crate" : r < 0.6 ? "buoy" : r < 0.8 ? "float" : rowNo > 3 ? "boat" : "crate";
      const s = next + (ramp ? 5.5 : 0);
      add(kind, l, s + KINDS[kind].len / 2);
      end = Math.max(end, s + KINDS[kind].len);
    }
    ride.rows.push({ s: next, end, free, prev, blocked, v });
    const row = ride.rows[ride.rows.length - 1];
    // Coins show the way: an arc above a ramp, otherwise a line in the free lane
    if (ramp) {
      const air = (2 * RAMP) / GRAV,
        s0 = next + KINDS.ramp.len;
      for (let i = 1; i <= 6; i++) {
        const u = (i / 7) * air;
        add("coin", free, s0 + v * u, RAMP * u - (GRAV * u * u) / 2 + 0.7);
      }
      end = Math.max(end, s0 + v * air);
    } else if (rand() < 0.75) {
      const c = 3 + Math.floor(rand() * 3);
      for (let i = 0; i < c; i++) add("coin", free, next + (i - (c - 1) / 2) * 1.9, 0.7);
      end = Math.max(end, next + (c - 1) * 0.95);
    } else if (rand() < 0.6) {
      // Dare: coins above a crate
      const low = ride.objs.find((o) => o.kind === "crate" && o.s > next - 1 && blocked.includes(o.lane));
      if (low) for (let i = -1; i <= 1; i++) add("coin", low.lane, low.s + i * 1.7, 2.3 - Math.abs(i) * 0.35);
    }
    row.end = end;
    rowNo++;
    next = end + v * (1.02 - 0.3 * hard) + rand() * 5;
  }

  function finish(reason) {
    if (!ride.over) {
      ride.over = reason;
      ride.events.push({ type: "end", reason });
    }
  }
  function hit(o) {
    o.hit = true;
    ride.lives--;
    ride.stun = STUN;
    ride.safe = SAFE;
    ride.events.push({ type: "hit", id: o.id, kind: o.kind, x: o.x, lives: ride.lives });
    if (ride.lives <= 0) finish("crash");
  }
  function takeOff(v, big) {
    ride.vy = v;
    ride.air = true;
    ride.big = big;
    queued = 0;
    ride.events.push({ type: big ? "ramp" : "jump" });
  }

  function step() {
    const h = STEP;
    ride.t += h;
    // Build the course; the water stays clear just before the end
    while (next < ride.s + AHEAD && ride.t + (next - ride.s) / ride.v < duration - 1.2) buildRow();
    const want = speedAt(ride.t) * (ride.stun > 0 ? 0.5 : 1);
    ride.v += (want - ride.v) * Math.min(1, h * (ride.stun > 0 ? 9 : 3));
    ride.s += ride.v * h;
    ride.stun = Math.max(0, ride.stun - h);
    ride.safe = Math.max(0, ride.safe - h);

    const tx = ride.lane * LANE,
      k = LANE / LANE_TIME,
      dx = tx - ride.x;
    const nx = Math.abs(dx) <= k * h ? tx : ride.x + Math.sign(dx) * k * h;
    ride.vx = (nx - ride.x) / h;
    ride.x = nx;

    if (ride.air) {
      ride.y += ride.vy * h;
      ride.vy -= GRAV * h;
      if (ride.y <= 0) {
        ride.y = 0;
        ride.vy = 0;
        ride.air = false;
        ride.events.push({ type: "land", big: ride.big });
        ride.big = false;
      }
    }
    if (queued > 0) {
      queued -= h;
      if (!ride.air) takeOff(JUMP, false);
    }

    let onRamp = false;
    for (const o of ride.objs) {
      if (o.gone || o.hit) continue;
      const K = KINDS[o.kind],
        d = o.s - ride.s,
        ax = Math.abs(o.x - ride.x);
      if (o.kind === "coin") {
        if (Math.abs(d) < 1 && ax < K.w && Math.abs(o.y - 0.7 - ride.y) < 1.25) {
          o.gone = true;
          ride.coins++;
          ride.events.push({ type: "coin", x: o.x, y: o.y, n: ride.coins });
        }
      } else if (o.kind === "ramp") {
        // o.s is the start of the ramp
        if (d < 0 && d > -K.len && ax < K.w && !ride.air) {
          onRamp = true;
          ride.y = (-d / K.len) * 1.1;
          if (-d > K.len * 0.85) {
            o.hit = true;
            ride.bonus += 15;
            takeOff(RAMP, true);
          }
        }
      } else if (Math.abs(d) < K.len / 2 + BODY && ax < K.w + 0.3 && ride.y < K.h) {
        if (ride.safe <= 0) hit(o);
      } else if (d < -(K.len / 2 + BODY) && !o.passed) {
        o.passed = true;
        if (ax < K.w + 0.3 && ride.air) {
          ride.bonus += 5;
          ride.events.push({ type: "over", x: o.x });
        }
      }
      if (ride.over) break;
    }
    // Left the ramp sideways: drop back onto the water
    if (!ride.air && !onRamp && ride.y > 0) {
      ride.air = true;
      ride.vy = 0;
    }
    if (ride.objs.length && ride.objs.some((o) => o.gone || o.s < ride.s - 14))
      ride.objs = ride.objs.filter((o) => o.s >= ride.s - 14 && !o.gone);
    while (ride.rows.length && ride.rows[0].end < ride.s - 14) ride.rows.shift();
    ride.score = Math.floor(ride.s / 4) + ride.coins * 10 + ride.bonus;
    if (!ride.over && ride.t >= duration) finish("time");
  }

  return {
    state: ride,
    move(d) {
      if (ride.over) return;
      const l = clampLane(ride.lane + Math.sign(d));
      if (l !== ride.lane) {
        ride.lane = l;
        ride.events.push({ type: "move", d: Math.sign(d) });
      }
    },
    // A jump pressed just before landing is remembered and fires on touchdown.
    jump() {
      if (!ride.over) queued = 0.16;
    },
    // Advances by dt seconds and returns the events since the last call.
    tick(dt) {
      acc += Math.min(dt, 0.1);
      while (acc >= STEP && !ride.over) {
        acc -= STEP;
        step();
      }
      const e = ride.events;
      ride.events = [];
      return e;
    },
    stop() {
      finish("stop");
    },
  };
}
