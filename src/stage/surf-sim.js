// Surf simulation: pure logic without rendering, so it can be tested in Node.
// Fixed time step, seeded randomness. Units are metres and seconds; the ride moves towards growing s.
const STEP = 1 / 120;
export const LANE = 2.3; // distance between lane centres
export const SECONDS = 40; // longest ride, finish line included
const GRAV = 26,
  JUMP = 10.2,
  RAMP = 14.2; // jump: about 0.78 s and 2.0 m high, ramp: 1.1 s and 3.9 m
const LANE_TIME = 0.17; // duration of a lane change
const STUN = 0.7,
  SAFE = 1.7; // dazed after a hit; SAFE is the total time without further hits
const BODY = 0.55; // half length of the board that counts for collisions
const AHEAD = 95; // how far ahead the course is built

// Sharks are the main obstacle. Everything they do follows the distance to the player instead of the clock:
// whatever happens on the way, a shark has taken its final lane long before he arrives.
export const PULL = 0.35; // share of the way that a shark swims along with the player
const FROM = 1.95,
  SET = 0.8; // seconds before the meeting: the shark starts to move, it stays in its lane
const LEAP = 3.4; // height of the arc across the lanes
/**
 * v: speed at the start and at the end, gap: seconds between two rows at the start and at the end, two: chance of a
 * second blocked lane,
 * sweep: chance that a pair of lanes is patrolled, leap: chance of a leaping shark, ring and tandem: chance of a row
 * with that ramp.
 */
export const STAGES = [
  { v: [12.5, 20.5], gap: [1.2, 0.9], two: [0.35, 0.8], sweep: 0.3, leap: 0.3, ring: 0.05, tandem: 0.07, points: 1 },
  {
    v: [14.5, 23],
    gap: [1.05, 0.82],
    two: [0.5, 0.88],
    sweep: 0.38,
    leap: 0.36,
    ring: 0.13,
    tandem: 0.09,
    points: 1.3,
  },
  { v: [16.5, 26], gap: [0.95, 0.75], two: [0.6, 0.95], sweep: 0.45, leap: 0.42, ring: 0.18, tandem: 0.1, points: 1.6 },
];
const RING_ROW = 7; // a ride without a ring so far gets one here
// sideways and in height: inside is a clean pass, up to the outer value he touches the rim
export const RING = { in: 0.8, out: 2.1, low: 1.2, high: 2.4 };
const POINTS = { past: 20, crate: 35, shark: 50, ramp: 15, ring: 150 };
export const FINISH = 100; // points at the finish for every life that is left
const CALM = 3.6; // open water before the finish, in seconds

// len: length, h: height, w: half width (generous in favour of the player)
export const KINDS = {
  shark: { len: 2.2, h: 1, w: 0.7 },
  buoy: { len: 1.0, h: 1.35, w: 0.62 },
  crate: { len: 1.2, h: 0.95, w: 0.75 },
  ramp: { len: 3.0, h: 0, w: 0.95 },
  coin: { len: 0, h: 0, w: 0.95 },
  ring: { len: 0, h: 0, w: 2.1 },
};
/**
 * What a shark does. hop: a jump clears it.
 *   cross: swims from another lane or from outside into its lane      along: swims ahead in the same direction, so he
 * catches up slowly
 *   sweep: patrols two neighbouring lanes                            leap:  flies over the lanes in an arc and keeps
 * leaping, no way over it
 */
export const ACTS = { cross: { hop: true }, along: { hop: true }, sweep: { hop: true }, leap: { hop: false } };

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
const unit = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => {
  t = unit(t);
  return t * t * (3 - 2 * t);
};

export function createSurf({ seed = 1, seconds = SECONDS, lives = 3, stage = 1 } = {}) {
  const L = STAGES[Math.max(1, Math.min(STAGES.length, stage | 0)) - 1],
    [startSpeed, endSpeed] = L.v;
  const duration = Math.max(5, Math.min(SECONDS, seconds));
  const rand = rng(seed);
  const ride = {
    t: 0,
    T: duration,
    s: 0,
    v: startSpeed,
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
    goal: 0,
    rings: 0,
    leapt: 0,
    objs: [],
    events: [],
    rows: [], // rows built so far with their free lane, for tests and the demo pilot
  };
  let id = 0,
    next = 34,
    free = 0,
    acc = 0,
    queued = 0,
    rowNo = 0,
    ringSeen = false;

  const gapAt = (hard) => L.gap[0] + (L.gap[1] - L.gap[0]) * hard;
  const speedAt = (t) => startSpeed + (endSpeed - startSpeed) * Math.min(1, t / SECONDS);
  const add = (kind, lane, s, y = 0) => {
    const o = { id: ++id, kind, lane, x: lane * LANE, s, y, hit: false, gone: false };
    ride.objs.push(o);
    return o;
  };

  // Lanes on the way from one lane to another, the start included
  const between = (f, l) => {
    const out = [];
    for (let k = f; k !== l; k += Math.sign(l - f)) out.push(k);
    return out;
  };
  // Returns the end of the stretch in which it can be met
  function addShark(act, from, lane, s, v) {
    const long = act === "along" ? 1 / (1 - PULL) : 1,
      half = (KINDS.shark.len / 2) * long + (long - 1) * BODY,
      o = add("shark", lane, s + half);
    Object.assign(o, {
      act,
      from,
      at: o.s,
      v,
      hop: ACTS[act].hop,
      h: ACTS[act].hop ? KINDS.shark.h : 3,
      air: false,
      u: 0,
    });
    swim(o);
    return s + half * 2;
  }
  function swim(o) {
    const d = o.at - ride.s,
      f = o.v * FROM,
      e = o.v * SET,
      u = (o.u = unit((f - d) / (f - e)));
    if (o.act === "sweep") {
      o.x = ((o.from + o.lane) / 2 + Math.cos((d / o.v) * 2.4 + o.id) / 2) * LANE;
      return;
    }
    o.x = mixed(o.from, o.lane, o.act === "leap" ? u : smooth(u)) * LANE;
    if (o.act === "along") {
      o.s = o.at - PULL * Math.min(d, o.v * 1.5);
      o.x += Math.sin(d * 0.22 + o.id) * 0.18;
    }
    if (o.act === "leap") {
      // one arc across the lanes, then a smaller one towards the player at the moment they meet
      const w = unit((e * 0.75 - d) / (e * 1.5));
      o.y = Math.sin(Math.PI * u) * LEAP * (o.from === o.lane ? 0.6 : 1) + Math.sin(Math.PI * w) * 1.5;
      o.air = o.y > 0.05;
      o.rise = u < 1 ? Math.cos(Math.PI * u) : w > 0 && w < 1 ? Math.cos(Math.PI * w) : 0;
    }
  }
  const mixed = (a, b, t) => a + (b - a) * t;

  /**
   * A ramp in the lane next to the free one, with a pair of sharks or a ring of fire behind it. Nobody has to take it.
   * The flight starts at LIP; `at` gives the place and height of the board after u seconds.
   */
  const LIP = KINDS.ramp.len * 0.85,
    LIFT = 0.935,
    FLIGHT = (RAMP + Math.sqrt(RAMP * RAMP + 2 * GRAV * LIFT)) / GRAV;
  function buildDare(ring, v, hard) {
    const lane = free || (rand() < 0.5 ? -1 : 1),
      l = free ? 0 : lane,
      s0 = next + LIP,
      top = RAMP / GRAV;
    const at = (u) => [s0 + v * u, LIFT + RAMP * u - (GRAV * u * u) / 2],
      under = (u) => addShark("cross", l * 2, l, at(u)[0] - KINDS.shark.len / 2, v);
    const blocked = [l],
      kind = ring ? (stage > 2 ? ["ring", "rings", "over"][Math.floor(rand() * 3)] : "ring") : "tandem";
    add("ramp", l, next);
    if (kind === "tandem") {
      under(0.34);
      under(0.68);
    }
    if (kind === "over") under(top);
    if (ring) {
      ringSeen = true;
      for (const u of kind === "rings" ? [top - 0.2, top + 0.2] : [top]) add("ring", l, ...at(u));
    }
    for (let i = 1; i <= 6; i++) {
      const [s, y] = at((i / 7) * FLIGHT);
      add("coin", l, s, y + 0.7);
    }
    if (free && rand() < L.two[0] + (L.two[1] - L.two[0]) * hard) {
      blocked.push(-free);
      addShark("cross", -free * 2, -free, next, v);
    }
    return { blocked, dare: kind, end: s0 + v * FLIGHT + 1 };
  }

  // A row blocks at most two lanes. The free lane moves by at most one per row,
  // and the gap between two rows always leaves time to react and switch.
  function buildRow() {
    const tHere = ride.t + (next - ride.s) / Math.max(ride.v, startSpeed);
    const hard = Math.min(1, tHere / 36);
    const v = speedAt(tHere);
    const prev = free;
    if (rand() < 0.62) free = clampLane(free + (rand() < 0.5 ? -1 : 1));
    const dice = rowNo > 3 ? rand() : 1,
      ring = dice < L.ring || (rowNo === RING_ROW && !ringSeen);
    if (ring || dice < L.ring + L.tandem) {
      const row = { s: next, free, prev, v, ...buildDare(ring, v, hard) };
      row.sharks = ride.objs.filter((o) => o.act && o.at >= next).length;
      ride.rows.push(row);
      rowNo++;
      next = row.end + v * gapAt(hard) + rand() * 4;
      return;
    }
    const blocked = [],
      taken = [];
    let end = next;
    const others = [-1, 0, 1].filter((l) => l !== free);
    const n = rowNo < 2 ? 1 : rand() < L.two[0] + (L.two[1] - L.two[0]) * hard ? 2 : 1;
    if (n === 1) blocked.push(others[rand() < 0.5 ? 0 : 1]);
    else blocked.push(...others);
    // A ramp sits on the free lane: taking it launches the player over the row.
    const ramp = rowNo > 2 && rand() < 0.2;
    if (ramp) add("ramp", free, next);
    const s0 = next + (ramp ? 5.5 : 0),
      pair = blocked.length === 2 && Math.abs(blocked[0] - blocked[1]) === 1;
    if (pair && !ramp && rand() < L.sweep) end = Math.max(end, addShark("sweep", blocked[0], blocked[1], s0, v));
    else
      blocked.forEach((l, i) => {
        // The first obstacle of a row is always a shark, now and then a crate or a buoy keeps it company
        if (i > 0 && rand() < 0.45) {
          const kind = rand() < 0.55 ? "crate" : "buoy";
          add(kind, l, s0 + KINDS[kind].len / 2);
          end = Math.max(end, s0 + KINDS[kind].len);
          return;
        }
        const r = rand(),
          act = rowNo < 2 ? "cross" : r < (1 - L.leap) * 0.6 ? "cross" : r < 1 - L.leap ? "along" : "leap";
        // It comes from a lane whose way is free: from outside, or from the lane he will need, which it leaves in time
        const ways = [l - 1, l + 1, l - 2, l + 2].filter(
          (f) =>
            Math.abs(f) <= 2 &&
            !between(f, l).some((k) => blocked.includes(k)) &&
            !(ramp && between(f, l).includes(free)) &&
            !taken.some((t) => between(f, l).includes(t)),
        );
        const from = act === "along" || !ways.length ? l : ways[Math.floor(rand() * ways.length)];
        taken.push(...between(from, l));
        end = Math.max(end, addShark(act, from, l, s0, v));
      });
    ride.rows.push({
      s: next,
      end,
      free,
      prev,
      blocked,
      v,
      sharks: ride.objs.filter((o) => o.kind === "shark" && o.at >= next).length,
    });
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
      // Dare: coins above a shark or a crate that a jump clears
      const low = ride.objs.find(
        (o) => o.s > next - 1 && blocked.includes(o.lane) && (o.kind === "crate" || o.act === "cross"),
      );
      if (low) for (let i = -1; i <= 1; i++) add("coin", low.lane, low.s + i * 1.7, 2.3 - Math.abs(i) * 0.35);
    }
    row.end = end;
    rowNo++;
    next = end + v * gapAt(hard) + rand() * 4;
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
    ride.leapt = 0;
    queued = 0;
    ride.events.push({ type: big ? "ramp" : "jump" });
  }

  function step() {
    const h = STEP;
    ride.t += h;
    // Build the course; the water stays clear just before the end
    while (next < ride.s + AHEAD && ride.t + (next - ride.s) / ride.v < duration - CALM) buildRow();
    // The finish line stands behind the last row; nothing is in the way any more
    if (!ride.goal && ride.t > duration - CALM + 1) ride.goal = Math.max(next - 6, ride.s + ride.v * (CALM - 1.2));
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
      if (o.act) swim(o);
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
            ride.bonus += POINTS.ramp;
            takeOff(RAMP, true);
          }
        }
      } else if (o.kind === "ring") {
        if (d > 0 || o.passed) continue;
        o.passed = true;
        const dy = Math.abs(ride.y - o.y);
        if (ride.air && ax < RING.in && dy < RING.low) {
          ride.rings++;
          ride.bonus += POINTS.ring;
          ride.events.push({ type: "ring", x: o.x, y: o.y, n: ride.rings });
        } else if (ride.air && ax < RING.out && dy < RING.high) ride.events.push({ type: "rim", x: o.x, y: o.y });
      } else if (
        Math.abs(d) < K.len / 2 + BODY &&
        ax < K.w + 0.3 &&
        ride.y < (o.h || K.h) &&
        !(o.act === "leap" && o.u < 1)
      ) {
        if (ride.safe <= 0) hit(o);
      } else if (d < -(K.len / 2 + BODY) && !o.passed) {
        o.passed = true;
        if (ax < K.w + 0.3 && ride.air) {
          ride.bonus += o.act ? POINTS.shark : POINTS.crate;
          if (o.act) ride.leapt++;
          ride.events.push({ type: "over", x: o.x, kind: o.kind, n: ride.leapt });
        } else if (o.act) {
          ride.bonus += POINTS.past;
          ride.events.push({ type: "past", x: o.x });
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
    if (!ride.over && (ride.t >= duration || (ride.goal && ride.s >= ride.goal))) {
      ride.bonus += FINISH * ride.lives;
      finish("goal");
    }
    ride.score = Math.floor((ride.s / 4 + ride.coins * 10 + ride.bonus) * L.points);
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
      acc += Math.min(dt, 0.25);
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
